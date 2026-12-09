import { randomUUID } from 'node:crypto';
import { AppError, blindIndex, type MetadataDemografica, type ScoringDecisionPayload } from '@neolend/shared';
import Redis from 'ioredis';
import { z } from 'zod';
import { scoringRepository as store } from '../repositories/scoring.repository';
import { BureauService } from './bureau.service';
import { explain } from './model.service';
import { publishDomainEvent, TOPICS } from '../events/producers/event.producer';
import type { Evaluation } from '../entities/scoring.entity';

const simulator = process.env.SIMULADORES_URL || 'http://localhost:3010';
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  lazyConnect: true, connectTimeout: 1000, commandTimeout: 1500, maxRetriesPerRequest: 0, enableOfflineQueue: false,
});
redis.on('error', () => {});
export const bureau = new BureauService(redis, process.env.BURO_SOAP_URL || simulator + '/buro/soap');

export const evaluationSchema = z.object({
  solicitudId: z.string().trim().min(1).max(100),
  solicitanteId: z.string().trim().min(1).max(100),
  ci: z.string().trim().regex(/^[a-zA-Z0-9-]{4,24}$/),
  metadataDemografica: z.object({
    sexo: z.string().trim().min(1).max(25).optional(),
    edad: z.number().int().min(18).max(120).optional(),
    zona: z.string().trim().min(1).max(100).optional(),
  }).optional(),
});
type Input = z.infer<typeof evaluationSchema>;
type Result = ScoringDecisionPayload & { logOddsBase: number; logOdds: number; umbral: number };

const quality = z.number().min(0).max(1);
const sourcesSchema = z.object({
  serviciosPublicos: quality, billeteras: quality, ecommerce: quality, recargas: quality,
});

async function alternativeSources(ci: string) {
  try {
    const response = await fetch(simulator + '/fuentes/' + encodeURIComponent(ci), { signal: AbortSignal.timeout(10_000) });
    if (response.ok) return sourcesSchema.parse(await response.json());
  } catch {
    // Source unavailable or incompatible. The decision uses neutral values and goes to review.
  }
  return undefined;
}

function resultOf(row: Evaluation): Result {
  return JSON.parse(row.payload) as Result;
}

function forRequest(row: Evaluation, input: Input) {
  const result = resultOf(row);
  if (result.solicitanteId !== input.solicitanteId || result.documentoHash !== blindIndex(input.ci)) {
    throw new AppError('SOLICITUD_CONFLICTO', 'La solicitud ya tiene una evaluación con otros datos', 409);
  }
  return result;
}

export async function evaluate(input: Input): Promise<Result> {
  const then = performance.now();
  const prior = await store.evaluation(input.solicitudId);
  if (prior) return forRequest(prior, input);

  const model = await store.model();
  const [credit, sources, education] = await Promise.all([
    bureau.lookup(input.ci), alternativeSources(input.ci), store.education(input.solicitanteId),
  ]);
  const variablesEntrada = { buro: credit.value,
    ...(sources ?? { serviciosPublicos: 0.5, billeteras: 0.5, ecommerce: 0.5, recargas: 0.5 }),
    educacion: Math.min(5, Math.max(education, 0)) / 5 };
  const fallback = credit.state === 'FALLBACK_SIN_BURO';
  const explanation = explain(model, variablesEntrada, fallback);
  const result: Result = {
    solicitudId: input.solicitudId, solicitanteId: input.solicitanteId, documentoHash: blindIndex(input.ci),
    modeloVersion: model.version, modeloSlot: model.slot, variablesEntrada, ...explanation,
    umbral: model.umbral,
    resultado: fallback || !sources ? 'REVISION_MANUAL' : explanation.puntaje >= model.umbral ? 'APROBADO' : 'RECHAZADO',
    buroEstado: credit.state, latenciaMs: Math.round(performance.now() - then),
  };
  const stored = await store.insert({ id: randomUUID(), solicitudId: input.solicitudId,
    payload: JSON.stringify(result), demografia: input.metadataDemografica ? JSON.stringify(input.metadataDemografica) : null,
    createdAt: new Date(), publishedAt: null });
  if (!stored) throw new Error('No se pudo recuperar la evaluación guardada');
  return forRequest(stored, input);
}

export const recent = async () => (await store.recent()).map(resultOf);

export async function fairnessReport(month: string) {
  const [year, number] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, number - 1, 1, 4));
  const end = new Date(Date.UTC(year, number, 1, 4));
  const rows = await store.month(start, end);
  const groups = new Map<string, { dimension: string; grupo: string; total: number; aprobadas: number }>();
  for (const row of rows) {
    const data = row.demografia ? JSON.parse(row.demografia) as MetadataDemografica : {};
    const ageBand = data.edad === undefined ? undefined : data.edad < 30 ? '18–29' : data.edad < 45 ? '30–44' : data.edad < 60 ? '45–59' : '60+';
    const labels = { sexo: data.sexo, edad: ageBand, zona: data.zona };
    const approved = resultOf(row).resultado === 'APROBADO';
    for (const [dimension, value] of Object.entries(labels)) {
      const grupo = value ?? 'Sin dato';
      const key = dimension + ':' + grupo;
      const entry = groups.get(key) ?? { dimension, grupo, total: 0, aprobadas: 0 };
      entry.total++;
      if (approved) entry.aprobadas++;
      groups.set(key, entry);
    }
  }
  const latency = rows.map(row => resultOf(row).latenciaMs).sort((a, b) => a - b);
  return { mes: month, total: rows.length,
    p95Ms: latency.length ? latency[Math.ceil(latency.length * 0.95) - 1] : null,
    grupos: [...groups.values()].map(group => ({ ...group, tasaAprobacion: group.aprobadas / group.total })) };
}

export async function startScoring() {
  await redis.connect().catch(() => undefined);
  let active = true;
  let inProgress: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (inProgress || !active) return;
    inProgress = (async () => {
      for (let index = 0; index < 20 && active; index++) {
        const dispatched = await store.dispatch(async row => {
          const payload = resultOf(row);
          await publishDomainEvent(TOPICS.SCORING_DECISION, payload, {
            eventId: row.id, key: row.solicitudId, correlationId: row.solicitudId,
          });
        });
        if (!dispatched) break;
      }
    })().catch(() => console.warn('[ms-scoring] Publicación pendiente, se reintentará'))
      .finally(() => { inProgress = undefined; });
  }, 1000);
  return async () => {
    active = false;
    clearInterval(timer);
    redis.disconnect();
    await inProgress;
  };
}
