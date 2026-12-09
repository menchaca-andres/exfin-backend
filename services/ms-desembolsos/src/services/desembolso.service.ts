import {
  AppError,
  type CanalDesembolso,
  type CreditoAprobadoPayload,
  type CreditoDesembolsadoPayload,
  type DesembolsoFallidoPayload,
  type UserContext,
} from '@neolend/shared';
import {
  getCanalesAlternativos,
  getChannelAdapter,
  type ChannelAdapter,
} from '../adapters/channel.adapter';
import type { DesembolsoEntity } from '../entities/desembolso.entity';
import {
  DesembolsoRepository,
  type DesembolsoFilters,
} from '../repositories/desembolso.repository';
import { publishDomainEvent, TOPICS } from '../events/producers/event.producer';

export const DEFAULT_MAX_RETRIES = 3;
export const DEFAULT_BACKOFF_BASE_MS = Number(process.env.DESEMBOLSO_BACKOFF_BASE_MS || 250);

export interface DesembolsoServiceDeps {
  repo?: DesembolsoRepository;
  adapterResolver?: (canal: CanalDesembolso) => ChannelAdapter;
  sleep?: (ms: number) => Promise<void>;
  publish?: typeof publishDomainEvent;
  maxRetries?: number;
  backoffBaseMs?: number;
}

export function enmascararCuenta(cuenta: string): string {
  const trimmed = cuenta.trim();
  if (trimmed.length <= 4) return trimmed;
  return `${'*'.repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function buildReferenciaUnica(creditoId: string): string {
  return `DESEMB-${creditoId}`;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export class DesembolsoService {
  private readonly repo: DesembolsoRepository;
  private readonly adapterResolver: (canal: CanalDesembolso) => ChannelAdapter;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly publish: typeof publishDomainEvent;
  private readonly maxRetries: number;
  private readonly backoffBaseMs: number;

  constructor(deps: DesembolsoServiceDeps = {}) {
    this.repo = deps.repo ?? new DesembolsoRepository();
    this.adapterResolver = deps.adapterResolver ?? getChannelAdapter;
    this.sleep = deps.sleep ?? defaultSleep;
    this.publish = deps.publish ?? publishDomainEvent;
    this.maxRetries = deps.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.backoffBaseMs = deps.backoffBaseMs ?? DEFAULT_BACKOFF_BASE_MS;
  }

  /**
   * Idempotent disbursement execution from credito.aprobado event or API trigger.
   * Uses a unique referenciaUnica (`DESEMB-<creditoId>`) so duplicate events NEVER disburse twice.
   */
  async procesarDesdeCreditoAprobado(
    payload: CreditoAprobadoPayload,
    correlationId?: string,
  ): Promise<{ desembolso: DesembolsoEntity; idempotentHit: boolean }> {
    const referenciaUnica = buildReferenciaUnica(payload.creditoId);

    const existing = await this.repo.findByReferenciaUnica(referenciaUnica);
    if (existing) {
      return { desembolso: existing, idempotentHit: true };
    }

    const { entity, created } = await this.repo.createIdempotent({
      creditoId: payload.creditoId,
      solicitudId: payload.solicitudId,
      solicitanteId: payload.solicitanteId,
      fondoId: payload.fondoId || 'fondo-andino-01',
      referenciaUnica,
      montoUsd: payload.montoUsd,
      plazoMeses: payload.plazoMeses,
      tasaAnualFinal: payload.tasaAnualFinal,
      canal: payload.canalDesembolso,
      cuentaDestino: payload.cuentaDestino,
      estado: 'PROCESANDO',
      intentos: 0,
      maxIntentos: this.maxRetries,
      canalesAlternativos: getCanalesAlternativos(payload.canalDesembolso),
    });

    if (!created) {
      return { desembolso: entity, idempotentHit: true };
    }

    const finalEntity = await this.ejecutarConReintentos(
      entity,
      correlationId ?? payload.creditoId,
    );
    return { desembolso: finalEntity, idempotentHit: false };
  }

  /**
   * Switch disbursement channel & destination account after failure, then re-execute.
   */
  async cambiarCanalYReintentar(
    desembolsoId: string,
    input: { nuevoCanal: CanalDesembolso; nuevaCuentaDestino: string },
    user?: UserContext,
  ): Promise<DesembolsoEntity> {
    const desembolso = await this.repo.requireById(desembolsoId);
    this.assertAccess(desembolso, user);

    if (desembolso.estado === 'DESEMBOLSADO') {
      throw new AppError(
        'ALREADY_DISBURSED',
        'Este crédito ya fue desembolsado; no se puede cambiar de canal',
        409,
      );
    }
    if (desembolso.estado === 'PROCESANDO') {
      throw new AppError(
        'DISBURSEMENT_IN_PROGRESS',
        'El desembolso se encuentra actualmente en proceso',
        409,
      );
    }

    desembolso.canal = input.nuevoCanal;
    desembolso.cuentaDestino = input.nuevaCuentaDestino;
    desembolso.estado = 'PROCESANDO';
    desembolso.ultimoError = null;
    desembolso.canalesAlternativos = getCanalesAlternativos(input.nuevoCanal);
    await this.repo.save(desembolso);

    return this.ejecutarConReintentos(desembolso, desembolso.creditoId);
  }

  /**
   * Retry disbursement on the current channel if previously failed.
   */
  async reintentar(desembolsoId: string, user?: UserContext): Promise<DesembolsoEntity> {
    const desembolso = await this.repo.requireById(desembolsoId);
    this.assertAccess(desembolso, user);

    if (desembolso.estado === 'DESEMBOLSADO') {
      throw new AppError('ALREADY_DISBURSED', 'Este crédito ya fue desembolsado', 409);
    }
    if (desembolso.estado === 'PROCESANDO') {
      throw new AppError('DISBURSEMENT_IN_PROGRESS', 'El desembolso está en proceso', 409);
    }

    desembolso.estado = 'PROCESANDO';
    desembolso.ultimoError = null;
    await this.repo.save(desembolso);

    return this.ejecutarConReintentos(desembolso, desembolso.creditoId);
  }

  async listar(filters: DesembolsoFilters, user?: UserContext): Promise<DesembolsoEntity[]> {
    const scoped: DesembolsoFilters = { ...filters };
    if (user?.rol === 'SOLICITANTE') {
      scoped.solicitanteId = user.userId;
    } else if (user?.rol === 'INVERSIONISTA' && user.fondoId) {
      scoped.fondoId = user.fondoId;
    }
    return this.repo.findAll(scoped);
  }

  async obtenerPorId(id: string, user?: UserContext): Promise<DesembolsoEntity> {
    const d = await this.repo.requireById(id);
    this.assertAccess(d, user);
    return d;
  }

  async obtenerPorCreditoId(creditoId: string, user?: UserContext): Promise<DesembolsoEntity> {
    const d = await this.repo.findByCreditoId(creditoId);
    if (!d) {
      throw new AppError(
        'DESEMBOLSO_NOT_FOUND',
        `No existe desembolso registrado para el crédito ${creditoId}`,
        404,
      );
    }
    this.assertAccess(d, user);
    return d;
  }

  /**
   * Core retry loop: up to 3 attempts with exponential backoff (base * 2^(attempt-1)).
   */
  private async ejecutarConReintentos(
    desembolso: DesembolsoEntity,
    correlationId: string,
  ): Promise<DesembolsoEntity> {
    const adapter = this.adapterResolver(desembolso.canal);
    const cuentaEnmascarada = enmascararCuenta(desembolso.cuentaDestino);
    let lastError = 'Error desconocido en el canal de desembolso';
    let intentosEnRonda = 0;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      // Exponential backoff before retries 2 and 3 (attempt 1 runs immediately)
      const backoffMs =
        attempt === 1 ? 0 : this.backoffBaseMs * Math.pow(2, attempt - 2);
      if (backoffMs > 0) {
        await this.sleep(backoffMs);
      }

      intentosEnRonda = attempt;
      desembolso.intentos += 1;

      const result = await adapter.ejecutar({
        referenciaUnica: desembolso.referenciaUnica,
        creditoId: desembolso.creditoId,
        montoUsd: Number(desembolso.montoUsd),
        cuentaDestino: desembolso.cuentaDestino,
        solicitanteId: desembolso.solicitanteId,
      });

      await this.repo.registrarIntento({
        desembolsoId: desembolso.id,
        numeroIntento: desembolso.intentos,
        canal: desembolso.canal,
        cuentaDestinoEnmascarada: cuentaEnmascarada,
        exitoso: result.exitoso,
        backoffMs,
        codigoRespuesta: result.codigoRespuesta,
        mensajeError: result.mensajeError ?? null,
        proveedorReferencia: result.proveedorReferencia ?? null,
      });

      if (result.exitoso) {
        desembolso.estado = 'DESEMBOLSADO';
        desembolso.ultimoError = null;
        desembolso.proveedorReferencia = result.proveedorReferencia ?? null;
        desembolso.codigoRetiro = result.codigoRetiro ?? null;
        desembolso.codigoVenceEn = result.codigoVenceEn ?? null;
        desembolso.desembolsadoEn = new Date();
        await this.repo.save(desembolso);

        const eventPayload: CreditoDesembolsadoPayload = {
          desembolsoId: desembolso.id,
          creditoId: desembolso.creditoId,
          solicitudId: desembolso.solicitudId,
          solicitanteId: desembolso.solicitanteId,
          fondoId: desembolso.fondoId,
          montoUsd: Number(desembolso.montoUsd),
          plazoMeses: desembolso.plazoMeses,
          tasaAnualFinal: Number(desembolso.tasaAnualFinal),
          canal: desembolso.canal,
          referenciaUnica: desembolso.referenciaUnica,
          codigoRetiro: desembolso.codigoRetiro ?? undefined,
          codigoVenceEn: desembolso.codigoVenceEn?.toISOString(),
        };

        await this.safePublish(TOPICS.CREDITO_DESEMBOLSADO, eventPayload, {
          key: desembolso.creditoId,
          correlationId,
        });

        return (await this.repo.findById(desembolso.id)) ?? desembolso;
      }

      lastError = result.mensajeError || `Fallo en intento ${attempt} (${result.codigoRespuesta})`;
      desembolso.ultimoError = lastError;
      await this.repo.save(desembolso);
    }

    // All 3 retries failed -> mark as requiring channel switch and publish desembolso.fallido
    desembolso.estado = 'REQUIERE_CAMBIO_CANAL';
    desembolso.ultimoError = lastError;
    desembolso.canalesAlternativos = getCanalesAlternativos(desembolso.canal);
    await this.repo.save(desembolso);

    const failedPayload: DesembolsoFallidoPayload = {
      desembolsoId: desembolso.id,
      creditoId: desembolso.creditoId,
      canal: desembolso.canal,
      intentos: intentosEnRonda,
      motivo: lastError,
    };

    await this.safePublish(TOPICS.DESEMBOLSO_FALLIDO, failedPayload, {
      key: desembolso.creditoId,
      correlationId,
    });

    return (await this.repo.findById(desembolso.id)) ?? desembolso;
  }

  private assertAccess(desembolso: DesembolsoEntity, user?: UserContext) {
    if (!user) return;
    if (user.rol === 'SOLICITANTE' && desembolso.solicitanteId !== user.userId) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para operar este desembolso', 403);
    }
    if (user.rol === 'INVERSIONISTA' && user.fondoId && desembolso.fondoId !== user.fondoId) {
      throw new AppError('FORBIDDEN', 'Este desembolso pertenece a otro fondo', 403);
    }
  }

  private async safePublish<T>(
    topic: (typeof TOPICS)[keyof typeof TOPICS],
    payload: T,
    options: { key: string; correlationId: string },
  ) {
    try {
      await this.publish(topic, payload, options);
    } catch (err) {
      console.error(`[ms-desembolsos] Error publicando evento ${topic}:`, err);
    }
  }
}
