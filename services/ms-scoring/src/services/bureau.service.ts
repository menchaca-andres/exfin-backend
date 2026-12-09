import { randomUUID } from 'node:crypto';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import Redis from 'ioredis';
import { z } from 'zod';
import { blindIndex, decryptAes256Gcm, encryptAes256Gcm, type ScoringDecisionPayload } from '@neolend/shared';

const maxAgeMs = 24 * 60 * 60 * 1000;
const retentionSeconds = 30 * 24 * 60 * 60;
const takePermit = `
  local clock = redis.call('TIME')
  local now = tonumber(clock[1]) * 1000000 + tonumber(clock[2])
  redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - 1000000)
  if redis.call('ZCARD', KEYS[1]) >= 10 then return 0 end
  redis.call('ZADD', KEYS[1], now, ARGV[1])
  redis.call('PEXPIRE', KEYS[1], 2000)
  return 1
`;

export class BureauCircuit {
  private history: boolean[] = [];
  private openUntil = 0;
  private probeInFlight = false;
  private generation = 0;
  constructor(private readonly now = Date.now) {}

  status() {
    if (!this.openUntil) return 'CLOSED';
    return this.now() < this.openUntil ? 'OPEN' : 'HALF_OPEN';
  }

  admit() {
    const state = this.status();
    if (state === 'OPEN' || this.probeInFlight) return undefined;
    const probe = state === 'HALF_OPEN';
    if (probe) this.probeInFlight = true;
    return { probe, generation: this.generation };
  }

  complete(admission: { probe: boolean; generation: number }, success?: boolean) {
    if (admission.generation !== this.generation) return;
    if (admission.probe) {
      this.probeInFlight = false;
      if (success === undefined) return;
      this.openUntil = success ? 0 : this.now() + 30_000;
      this.history = [];
      ++this.generation;
      return;
    }
    if (success === undefined) return;
    this.history.push(success);
    if (this.history.length > 10) this.history.shift();
    if (this.history.length === 10 && this.history.filter(value => !value).length >= 5) {
      this.openUntil = this.now() + 30_000;
      ++this.generation;
    }
  }
}

type BureauResult = { value: number; state: ScoringDecisionPayload['buroEstado'] };
const quality = z.number().finite().min(0).max(1);
const cacheValue = z.object({ value: quality, storedAt: z.number() });

export class BureauService {
  private circuit = new BureauCircuit();
  private stats = { consultas: 0, exitos: 0, fallos: 0, limitadas: 0, cacheFresca: 0, cacheVencida: 0, respaldo: 0 };
  private builder = new XMLBuilder({ ignoreAttributes: false });
  private parser = new XMLParser({ removeNSPrefix: true, processEntities: false });

  constructor(private readonly redis: Redis, private readonly endpoint: string) {}

  status() {
    const hits = this.stats.cacheFresca + this.stats.cacheVencida;
    return { estado: this.circuit.status(), limiteRps: 10, ...this.stats,
      tasaAciertosCache: this.stats.consultas ? hits / this.stats.consultas : 0 };
  }

  async lookup(ci: string): Promise<BureauResult> {
    this.stats.consultas++;
    const key = 'scoring:buro:' + blindIndex(ci);
    const cached = await this.redis.get(key)
      .then(data => data ? cacheValue.parse(JSON.parse(decryptAes256Gcm(data))) : undefined)
      .catch(() => undefined);
    const fresh = cached && Date.now() - cached.storedAt < maxAgeMs;
    if (fresh && this.circuit.status() === 'CLOSED') {
      this.stats.cacheFresca++;
      return { value: cached.value, state: 'CACHE_FRESH' };
    }

    const admission = this.circuit.admit();
    if (admission) {
      const allowed = await this.redis.eval(takePermit, 1, 'scoring:buro:limite', randomUUID()).catch(() => 0);
      if (allowed === 1) {
        try {
          const value = await this.fetchScore(ci);
          this.circuit.complete(admission, true);
          this.stats.exitos++;
          await this.redis.set(key, encryptAes256Gcm(JSON.stringify({ value, storedAt: Date.now() })),
            'EX', retentionSeconds).catch(() => undefined);
          return { value, state: 'OK' };
        } catch {
          this.circuit.complete(admission, false);
          this.stats.fallos++;
        }
      } else {
        this.stats.limitadas++;
        this.circuit.complete(admission);
      }
    }
    if (cached) {
      if (fresh) this.stats.cacheFresca++;
      else this.stats.cacheVencida++;
      return { value: cached.value, state: fresh ? 'CACHE_FRESH' : 'CACHE_STALE' };
    }
    this.stats.respaldo++;
    return { value: 0.5, state: 'FALLBACK_SIN_BURO' };
  }

  private async fetchScore(ci: string) {
    const body = this.builder.build({
      'soap:Envelope': {
        '@_xmlns:soap': 'http://schemas.xmlsoap.org/soap/envelope/',
        'soap:Body': { ConsultarBuro: { ci } },
      },
    });
    const response = await fetch(this.endpoint, { method: 'POST', body,
      headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: 'ConsultarBuro' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error('El buró respondió con HTTP ' + response.status);
    const xml = await response.text();
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML no admitido');
    const report = this.parser.parse(xml)?.Envelope?.Body?.ConsultarBuroResponse;
    if (report?.sinHistorial === true) return 0.5;
    return quality.parse(report?.calidad);
  }
}
