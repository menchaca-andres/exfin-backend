import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type {
  CanalDesembolso,
  CreditoAprobadoPayload,
  TopicName,
} from '@neolend/shared';
import {
  DesembolsoService,
  buildReferenciaUnica,
} from '../src/services/desembolso.service';
import type { DesembolsoEntity } from '../src/entities/desembolso.entity';
import type { DesembolsoIntentoEntity } from '../src/entities/desembolsoIntento.entity';
import type { DesembolsoRepository } from '../src/repositories/desembolso.repository';
import { generarCodigoRetiro, type ChannelAdapter } from '../src/adapters/channel.adapter';

function createInMemoryRepo() {
  const store = new Map<string, DesembolsoEntity>();

  const repo = {
    async findByReferenciaUnica(ref: string) {
      for (const item of store.values()) {
        if (item.referenciaUnica === ref) return item;
      }
      return null;
    },
    async findById(id: string) {
      return store.get(id) ?? null;
    },
    async findByCreditoId(creditoId: string) {
      for (const item of store.values()) {
        if (item.creditoId === creditoId) return item;
      }
      return null;
    },
    async findAll() {
      return Array.from(store.values());
    },
    async createIdempotent(data: Partial<DesembolsoEntity>) {
      for (const item of store.values()) {
        if (item.referenciaUnica === data.referenciaUnica) {
          return { entity: item, created: false };
        }
      }
      const entity = {
        id: crypto.randomUUID(),
        historialIntentos: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      } as DesembolsoEntity;
      store.set(entity.id, entity);
      return { entity, created: true };
    },
    async save(entity: DesembolsoEntity) {
      store.set(entity.id, entity);
      return entity;
    },
    async registrarIntento(data: Partial<DesembolsoIntentoEntity>) {
      const entity = store.get(data.desembolsoId!);
      const intento = {
        id: crypto.randomUUID(),
        ejecutadoEn: new Date(),
        ...data,
      } as DesembolsoIntentoEntity;
      entity?.historialIntentos?.push(intento);
      return intento;
    },
    async requireById(id: string) {
      const item = store.get(id);
      if (!item) throw new Error('Not found');
      return item;
    },
  };

  return repo as unknown as DesembolsoRepository;
}

function sampleApprovedEvent(overrides: Partial<CreditoAprobadoPayload> = {}): CreditoAprobadoPayload {
  return {
    creditoId: crypto.randomUUID(),
    solicitudId: 'sol-001',
    solicitanteId: 'usr-sol-001',
    fondoId: 'fondo-andino-01',
    montoUsd: 350,
    plazoMeses: 6,
    tasaAnualBase: 14,
    bonificacionTasa: 2,
    tasaAnualFinal: 12,
    puntajeScore: 780,
    aprobacionAutomatica: true,
    canalDesembolso: 'BILLETERA',
    cuentaDestino: '70123456',
    tiempoTotalMs: 1200,
    ...overrides,
  };
}

test('HU-07 CA-01 & CA-02: idempotency by referenciaUnica prevents double disbursement', async () => {
  const published: Array<{ topic: TopicName; payload: unknown }> = [];
  let adapterCalls = 0;

  const mockAdapter = (canal: CanalDesembolso): ChannelAdapter => ({
    canal,
    async ejecutar() {
      adapterCalls += 1;
      return {
        exitoso: true,
        codigoRespuesta: 'OK',
        proveedorReferencia: 'WLT-1234',
        origen: 'FALLBACK_LOCAL',
      };
    },
  });

  const service = new DesembolsoService({
    repo: createInMemoryRepo(),
    adapterResolver: mockAdapter,
    sleep: async () => undefined,
    publish: async (topic, payload) => {
      published.push({ topic, payload });
      return {} as never;
    },
  });

  const event = sampleApprovedEvent();
  const first = await service.procesarDesdeCreditoAprobado(event);
  const second = await service.procesarDesdeCreditoAprobado(event);

  assert.equal(first.idempotentHit, false);
  assert.equal(first.desembolso.estado, 'DESEMBOLSADO');
  assert.equal(first.desembolso.referenciaUnica, buildReferenciaUnica(event.creditoId));
  assert.equal(second.idempotentHit, true);
  assert.equal(adapterCalls, 1);
  assert.equal(published.length, 1);
  assert.equal(published[0].topic, 'credito.desembolsado');
});

test('HU-07 CA-03, CA-04 & CA-05: 3 retries with increasing backoff on *999, then channel switch to CORRESPONSAL generates withdrawal code', async () => {
  const published: Array<{ topic: TopicName; payload: unknown }> = [];
  const backoffDelays: number[] = [];

  const mockAdapter = (canal: CanalDesembolso): ChannelAdapter => ({
    canal,
    async ejecutar(req) {
      if (req.cuentaDestino.endsWith('999')) {
        return {
          exitoso: false,
          codigoRespuesta: 'ACCOUNT_REJECTED_999',
          mensajeError: 'Cuenta *999 rechazada',
          origen: 'FALLBACK_LOCAL',
        };
      }
      if (canal === 'CORRESPONSAL') {
        const { codigoRetiro, codigoVenceEn } = generarCodigoRetiro();
        return {
          exitoso: true,
          codigoRespuesta: 'CORRESPONSAL_CODE_ISSUED',
          proveedorReferencia: 'COR-9876',
          codigoRetiro,
          codigoVenceEn,
          origen: 'FALLBACK_LOCAL',
        };
      }
      return {
        exitoso: true,
        codigoRespuesta: 'OK',
        proveedorReferencia: 'BNK-0001',
        origen: 'FALLBACK_LOCAL',
      };
    },
  });

  const service = new DesembolsoService({
    repo: createInMemoryRepo(),
    adapterResolver: mockAdapter,
    sleep: async (ms) => {
      backoffDelays.push(ms);
    },
    backoffBaseMs: 100,
    publish: async (topic, payload) => {
      published.push({ topic, payload });
      return {} as never;
    },
  });

  // 1. Fails 3 times on account ending with 999
  const event = sampleApprovedEvent({
    canalDesembolso: 'BANCO',
    cuentaDestino: '2000123999',
  });
  const failed = await service.procesarDesdeCreditoAprobado(event);

  assert.equal(failed.desembolso.estado, 'REQUIERE_CAMBIO_CANAL');
  assert.equal(failed.desembolso.intentos, 3);
  assert.deepEqual(backoffDelays, [100, 200]); // increasing backoff before retry 2 and 3
  assert.deepEqual(failed.desembolso.canalesAlternativos, ['BILLETERA', 'CORRESPONSAL']);
  assert.equal(published[0].topic, 'desembolso.fallido');

  // 2. User switches channel to CORRESPONSAL
  const recovered = await service.cambiarCanalYReintentar(failed.desembolso.id, {
    nuevoCanal: 'CORRESPONSAL',
    nuevaCuentaDestino: 'AGENTE-LPZ-01',
  });

  assert.equal(recovered.estado, 'DESEMBOLSADO');
  assert.equal(recovered.canal, 'CORRESPONSAL');
  assert.ok(recovered.codigoRetiro?.startsWith('NL-'));
  assert.ok(recovered.codigoVenceEn instanceof Date);
  assert.equal(published[1].topic, 'credito.desembolsado');
});
