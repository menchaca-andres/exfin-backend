import {
  AppError,
  type CobranzaAcuerdoCreadoPayload,
  type CreditoAprobadoPayload,
  type CreditoRechazadoPayload,
  type CreditoReestructuradoPayload,
  type EducacionNivelPayload,
  type ScoringDecisionPayload,
  type UserContext,
} from '@neolend/shared';
import { AppDataSource } from '../config/dataSource';
import {
  CreditoAggregate,
  type AprobarManualCommand,
  type CreditoDomainEvent,
  type EvaluarSolicitudCommand,
  type RechazarManualCommand,
} from '../domain/credito.aggregate';
import type { CreditoEventEntity } from '../entities/creditoEvent.entity';
import type { EstadoCredito } from '../entities/creditoProyeccion.entity';
import { CreditoEventRepository } from '../repositories/creditoEvent.repository';
import {
  CreditoProyeccionRepository,
  type CreditoQueryFilters,
} from '../repositories/creditoProyeccion.repository';
import { BeneficioEducacionRepository } from '../repositories/beneficioEducacion.repository';
import { publishDomainEvent, TOPICS } from '../events/producers/event.producer';

const SNAPSHOT_EVERY_N_EVENTS = 5;

function toDomainEvent(e: CreditoEventEntity): CreditoDomainEvent {
  return {
    version: e.version,
    eventType: e.eventType,
    payload: e.payload,
    actorId: e.actorId,
    actorRol: e.actorRol,
    correlationId: e.correlationId,
    externalEventId: e.externalEventId,
    occurredAt: new Date(e.occurredAt),
  };
}

export class CreditoService {
  constructor(
    private readonly eventRepo = new CreditoEventRepository(),
    private readonly proyeccionRepo = new CreditoProyeccionRepository(),
    private readonly educacionRepo = new BeneficioEducacionRepository(),
  ) {}

  /**
   * Command: Evaluate a credit application using Event Sourcing + CQRS.
   * Idempotent by solicitudId if the exact application was already evaluated.
   */
  async evaluarSolicitud(cmd: EvaluarSolicitudCommand) {
    const existente = await this.proyeccionRepo.findBySolicitudId(cmd.solicitudId);
    if (existente) {
      return {
        credito: existente,
        idempotentHit: true,
        eventosGenerados: 0,
      };
    }

    const beneficio = await this.educacionRepo.findBySolicitanteId(cmd.solicitanteId);
    const bonificacionAplicable =
      cmd.bonificacionEducacion !== undefined
        ? cmd.bonificacionEducacion
        : Number(beneficio?.bonificacionTasa ?? 0);

    const aggregate = CreditoAggregate.evaluarSolicitud({
      ...cmd,
      bonificacionEducacion: bonificacionAplicable,
    });

    const state = aggregate.requireState();
    const uncommitted = aggregate.getUncommittedEvents();

    const proyeccion = await AppDataSource.transaction(async (manager) => {
      await this.eventRepo.appendEvents(state.creditoId, 0, uncommitted, manager);
      const saved = await this.proyeccionRepo.upsertFromState(state, manager);
      if (state.version % SNAPSHOT_EVERY_N_EVENTS === 0) {
        await this.eventRepo.saveSnapshot(
          state.creditoId,
          state.version,
          state as unknown as Record<string, unknown>,
          manager,
        );
      }
      return saved;
    });

    aggregate.clearUncommittedEvents();

    // Publish integration events AFTER successful DB commit
    await this.publishOutcomeEvent(state, cmd.correlationId ?? state.creditoId);

    return {
      credito: proyeccion,
      idempotentHit: false,
      eventosGenerados: uncommitted.length,
    };
  }

  /**
   * Command: Analyst manual approval (for > 500 USD, degraded bureau, or fraud review).
   */
  async aprobarManualmente(
    creditoId: string,
    cmd: AprobarManualCommand & { expectedVersion?: number },
  ) {
    const { proyeccion, state } = await AppDataSource.transaction(async (manager) => {
      const storedEvents = await this.eventRepo.findByCreditoId(creditoId, undefined, manager);
      if (storedEvents.length === 0) {
        throw new AppError('CREDITO_NOT_FOUND', `Crédito ${creditoId} no encontrado`, 404);
      }

      const aggregate = CreditoAggregate.rehydrate(storedEvents.map(toDomainEvent));
      const baseVersion = cmd.expectedVersion ?? aggregate.getVersion();

      if (cmd.expectedVersion !== undefined && cmd.expectedVersion !== aggregate.getVersion()) {
        throw new AppError(
          'CONCURRENCY_CONFLICT',
          `La versión del crédito cambió (esperada ${cmd.expectedVersion}, actual ${aggregate.getVersion()})`,
          409,
          { creditoId, expectedVersion: cmd.expectedVersion, currentVersion: aggregate.getVersion() },
        );
      }

      // Check latest education benefit if analyst didn't explicitly override bonificacionTasa
      let bonificacion = cmd.bonificacionTasa;
      if (bonificacion === undefined) {
        const current = aggregate.requireState();
        const beneficio = await this.educacionRepo.findBySolicitanteId(
          current.solicitanteId,
          manager,
        );
        if (beneficio && Number(beneficio.bonificacionTasa) > current.bonificacionTasa) {
          bonificacion = Number(beneficio.bonificacionTasa);
        }
      }

      aggregate.aprobarManualmente({
        ...cmd,
        bonificacionTasa: bonificacion,
      });

      const nextState = aggregate.requireState();
      const newEvents = aggregate.getUncommittedEvents();

      await this.eventRepo.appendEvents(creditoId, baseVersion, newEvents, manager);
      const saved = await this.proyeccionRepo.upsertFromState(nextState, manager);
      if (nextState.version % SNAPSHOT_EVERY_N_EVENTS === 0) {
        await this.eventRepo.saveSnapshot(
          creditoId,
          nextState.version,
          nextState as unknown as Record<string, unknown>,
          manager,
        );
      }

      return { proyeccion: saved, state: nextState };
    });

    await this.publishOutcomeEvent(state, cmd.correlationId ?? creditoId);
    return proyeccion;
  }

  /**
   * Command: Analyst manual rejection.
   */
  async rechazarManualmente(
    creditoId: string,
    cmd: RechazarManualCommand & { expectedVersion?: number },
  ) {
    const { proyeccion, state } = await AppDataSource.transaction(async (manager) => {
      const storedEvents = await this.eventRepo.findByCreditoId(creditoId, undefined, manager);
      if (storedEvents.length === 0) {
        throw new AppError('CREDITO_NOT_FOUND', `Crédito ${creditoId} no encontrado`, 404);
      }

      const aggregate = CreditoAggregate.rehydrate(storedEvents.map(toDomainEvent));
      const baseVersion = cmd.expectedVersion ?? aggregate.getVersion();

      if (cmd.expectedVersion !== undefined && cmd.expectedVersion !== aggregate.getVersion()) {
        throw new AppError(
          'CONCURRENCY_CONFLICT',
          `La versión del crédito cambió (esperada ${cmd.expectedVersion}, actual ${aggregate.getVersion()})`,
          409,
          { creditoId, expectedVersion: cmd.expectedVersion, currentVersion: aggregate.getVersion() },
        );
      }

      aggregate.rechazarManualmente(cmd);
      const nextState = aggregate.requireState();
      const newEvents = aggregate.getUncommittedEvents();

      await this.eventRepo.appendEvents(creditoId, baseVersion, newEvents, manager);
      const saved = await this.proyeccionRepo.upsertFromState(nextState, manager);
      return { proyeccion: saved, state: nextState };
    });

    await this.publishOutcomeEvent(state, cmd.correlationId ?? creditoId);
    return proyeccion;
  }

  /**
   * Query (CQRS): Read credits from materialized projection with role-based scoping.
   */
  async listarCreditos(query: CreditoQueryFilters, user?: UserContext) {
    const scopedFilters: CreditoQueryFilters = { ...query };

    if (user?.rol === 'SOLICITANTE') {
      scopedFilters.solicitanteId = user.userId;
    } else if (user?.rol === 'INVERSIONISTA' && user.fondoId) {
      scopedFilters.fondoId = user.fondoId;
    }

    return this.proyeccionRepo.findAll(scopedFilters);
  }

  /**
   * Query (CQRS): Analyst review inbox with full evidence (SHAP, sources, fraud alert).
   */
  async obtenerBandejaRevision() {
    return this.proyeccionRepo.findAll({
      estado: 'EN_REVISION_MANUAL' as EstadoCredito,
      soloRevisionManual: true,
    });
  }

  async obtenerCreditoPorId(creditoId: string, user?: UserContext) {
    const credito = await this.proyeccionRepo.findById(creditoId);
    if (!credito) {
      throw new AppError('CREDITO_NOT_FOUND', `Crédito ${creditoId} no encontrado`, 404);
    }

    if (user?.rol === 'SOLICITANTE' && credito.solicitanteId !== user.userId) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar este crédito', 403);
    }
    if (user?.rol === 'INVERSIONISTA' && user.fondoId && credito.fondoId !== user.fondoId) {
      throw new AppError('FORBIDDEN', 'Este crédito pertenece a otro fondo', 403);
    }

    return credito;
  }

  async obtenerEstadisticas() {
    return this.proyeccionRepo.getStats();
  }

  /**
   * Event Store Query: Raw immutable history of events for a credit aggregate.
   */
  async obtenerEventos(creditoId: string, user?: UserContext) {
    await this.obtenerCreditoPorId(creditoId, user);
    return this.eventRepo.findByCreditoId(creditoId);
  }

  /**
   * Time-Travel Reconstruction (CA-06):
   * Replays events from the append-only event store up to a given ISO timestamp.
   */
  async reconstruirEstado(creditoId: string, fechaIso?: string, user?: UserContext) {
    await this.obtenerCreditoPorId(creditoId, user);

    let fechaCorte: Date | undefined;
    if (fechaIso) {
      const parsed = new Date(fechaIso);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError('INVALID_DATE', `Fecha de corte inválida: ${fechaIso}`, 400);
      }
      fechaCorte = parsed;
    }

    const allEvents = await this.eventRepo.findByCreditoId(creditoId);
    const domainEvents = allEvents.map(toDomainEvent);
    const appliedEvents = fechaCorte
      ? domainEvents.filter((e) => e.occurredAt.getTime() <= fechaCorte!.getTime())
      : domainEvents;

    const aggregate = CreditoAggregate.rehydrate(domainEvents, fechaCorte);
    const estadoReconstruido = aggregate.getState();

    return {
      creditoId,
      fechaCorte: fechaCorte ? fechaCorte.toISOString() : new Date().toISOString(),
      versionEnFecha: aggregate.getVersion(),
      eventosTotales: allEvents.length,
      eventosReproducidos: appliedEvents.length,
      existeEnFecha: estadoReconstruido !== null,
      estadoReconstruido,
      eventosAplicados: appliedEvents.map((e) => ({
        version: e.version,
        eventType: e.eventType,
        occurredAt: e.occurredAt.toISOString(),
        actorId: e.actorId,
        actorRol: e.actorRol,
      })),
    };
  }

  /**
   * Education benefit lookup & helper upsert.
   */
  async obtenerBeneficioEducacion(solicitanteId: string) {
    const found = await this.educacionRepo.findBySolicitanteId(solicitanteId);
    return (
      found ?? {
        solicitanteId,
        nivel: 0,
        puntos: 0,
        bonificacionTasa: 0,
        cursosCompletados: 0,
      }
    );
  }

  async registrarBeneficioEducacion(payload: EducacionNivelPayload) {
    return this.educacionRepo.upsert(payload);
  }

  /**
   * Kafka Consumers: Idempotent event ingestion into the credit aggregate history.
   */
  async manejarScoringDecision(
    payload: ScoringDecisionPayload,
    externalEventId: string,
    correlationId: string,
  ) {
    const existing = await this.proyeccionRepo.findBySolicitudId(payload.solicitudId);
    if (!existing) {
      // Credit command hasn't been created yet (ms-solicitudes creates it synchronously via POST /evaluar)
      return;
    }

    const alreadyProcessed = await this.eventRepo.existsByExternalEventId(externalEventId);
    if (alreadyProcessed) return;

    await AppDataSource.transaction(async (manager) => {
      const storedEvents = await this.eventRepo.findByCreditoId(
        existing.creditoId,
        undefined,
        manager,
      );
      if (storedEvents.length === 0) return;

      const aggregate = CreditoAggregate.rehydrate(storedEvents.map(toDomainEvent));
      const baseVersion = aggregate.getVersion();
      aggregate.registrarScoringExterno(payload, externalEventId, correlationId);

      const newEvents = aggregate.getUncommittedEvents();
      await this.eventRepo.appendEvents(existing.creditoId, baseVersion, newEvents, manager);
      await this.proyeccionRepo.upsertFromState(aggregate.requireState(), manager);
    });
  }

  async manejarAcuerdoCobranza(
    payload: CobranzaAcuerdoCreadoPayload,
    externalEventId: string,
    correlationId: string,
  ) {
    const alreadyProcessed = await this.eventRepo.existsByExternalEventId(externalEventId);
    if (alreadyProcessed) return;

    await AppDataSource.transaction(async (manager) => {
      const storedEvents = await this.eventRepo.findByCreditoId(
        payload.creditoId,
        undefined,
        manager,
      );
      if (storedEvents.length === 0) {
        console.warn(`[ms-creditos] Acuerdo recibido para crédito inexistente ${payload.creditoId}`);
        return;
      }

      const aggregate = CreditoAggregate.rehydrate(storedEvents.map(toDomainEvent));
      const baseVersion = aggregate.getVersion();
      aggregate.registrarAcuerdoCobranza(payload, externalEventId, correlationId);

      const newEvents = aggregate.getUncommittedEvents();
      await this.eventRepo.appendEvents(payload.creditoId, baseVersion, newEvents, manager);
      await this.proyeccionRepo.upsertFromState(aggregate.requireState(), manager);
    });
  }

  async manejarCreditoReestructurado(
    payload: CreditoReestructuradoPayload,
    externalEventId: string,
    correlationId: string,
  ) {
    const alreadyProcessed = await this.eventRepo.existsByExternalEventId(externalEventId);
    if (alreadyProcessed) return;

    await AppDataSource.transaction(async (manager) => {
      const storedEvents = await this.eventRepo.findByCreditoId(
        payload.creditoId,
        undefined,
        manager,
      );
      if (storedEvents.length === 0) {
        console.warn(
          `[ms-creditos] Reestructuración recibida para crédito inexistente ${payload.creditoId}`,
        );
        return;
      }

      const aggregate = CreditoAggregate.rehydrate(storedEvents.map(toDomainEvent));
      const baseVersion = aggregate.getVersion();
      aggregate.registrarReestructuracion(payload, externalEventId, correlationId);

      const newEvents = aggregate.getUncommittedEvents();
      await this.eventRepo.appendEvents(payload.creditoId, baseVersion, newEvents, manager);
      await this.proyeccionRepo.upsertFromState(aggregate.requireState(), manager);
    });
  }

  private async publishOutcomeEvent(
    state: ReturnType<CreditoAggregate['requireState']>,
    correlationId: string,
  ) {
    try {
      if (state.estado === 'APROBADO') {
        const payload: CreditoAprobadoPayload = {
          creditoId: state.creditoId,
          solicitudId: state.solicitudId,
          solicitanteId: state.solicitanteId,
          fondoId: state.fondoId,
          montoUsd: state.montoUsd,
          plazoMeses: state.plazoMeses,
          tasaAnualBase: state.tasaAnualBase,
          bonificacionTasa: state.bonificacionTasa,
          tasaAnualFinal: state.tasaAnualFinal,
          puntajeScore: state.puntajeScore,
          aprobacionAutomatica: state.aprobacionAutomatica,
          canalDesembolso: state.canalDesembolso,
          cuentaDestino: state.cuentaDestino,
          tiempoTotalMs: state.tiempoTotalMs ?? 0,
        };
        await publishDomainEvent(TOPICS.CREDITO_APROBADO, payload, {
          key: state.creditoId,
          correlationId,
        });
      } else if (state.estado === 'RECHAZADO') {
        const payload: CreditoRechazadoPayload = {
          creditoId: state.creditoId,
          solicitudId: state.solicitudId,
          solicitanteId: state.solicitanteId,
          motivo: state.motivoRechazo ?? 'Rechazado',
          revisadoPor: state.revisadoPor ?? undefined,
        };
        await publishDomainEvent(TOPICS.CREDITO_RECHAZADO, payload, {
          key: state.creditoId,
          correlationId,
        });
      }
    } catch (err) {
      console.error(
        `[ms-creditos] Error publicando evento de salida para crédito ${state.creditoId}:`,
        err,
      );
    }
  }
}
