import crypto from 'node:crypto';
import {
  AppError,
  type CanalDesembolso,
  type CobranzaAcuerdoCreadoPayload,
  type CreditoReestructuradoPayload,
  type ResultadoScoring,
  type ScoringDecisionPayload,
  type ShapContribution,
} from '@neolend/shared';
import type { CreditoDomainEventType } from '../entities/creditoEvent.entity';
import type {
  AcuerdoResumen,
  AlertaFraudeResumen,
  BuroEstado,
  EstadoCredito,
} from '../entities/creditoProyeccion.entity';

export const AUTO_APPROVAL_MAX_USD = 500;
export const AUTO_APPROVAL_SLA_MS = 90_000;
export const MIN_ANNUAL_RATE = 6.0;
export const MAX_EDUCATION_BONUS = 5.0;

export interface CreditoDomainEvent {
  version: number;
  eventType: CreditoDomainEventType;
  payload: Record<string, unknown>;
  actorId?: string | null;
  actorRol?: string | null;
  correlationId?: string | null;
  externalEventId?: string | null;
  occurredAt: Date;
}

export interface CreditoState {
  creditoId: string;
  solicitudId: string;
  solicitanteId: string;
  nombreSolicitante: string | null;
  documentoSolicitante: string | null;
  documentoHash: string | null;
  fondoId: string;
  montoUsd: number;
  plazoMeses: number;
  tasaAnualBase: number;
  bonificacionTasa: number;
  tasaAnualFinal: number;
  canalDesembolso: CanalDesembolso;
  cuentaDestino: string;
  estado: EstadoCredito;
  aprobacionAutomatica: boolean;
  requiereRevisionManual: boolean;
  motivosEscalamiento: string[];
  puntajeScore: number;
  probabilidadIncumplimiento: number | null;
  resultadoScoring: ResultadoScoring;
  buroEstado: BuroEstado;
  modeloVersion: string | null;
  shapValues: ShapContribution[];
  fuentesResumen: Record<string, unknown>;
  alertaFraude: AlertaFraudeResumen | null;
  acuerdosCobranza: AcuerdoResumen[];
  motivoRechazo: string | null;
  revisadoPor: string | null;
  comentarioAnalista: string | null;
  tiempoTotalMs: number | null;
  solicitudIniciadaEn: Date;
  decididoEn: Date | null;
  version: number;
}

export interface EvaluarSolicitudCommand {
  creditoId?: string;
  solicitudId: string;
  solicitanteId: string;
  nombreSolicitante?: string | null;
  documentoSolicitante?: string | null;
  documentoHash?: string | null;
  fondoId?: string;
  montoUsd: number;
  plazoMeses: number;
  canalDesembolso: CanalDesembolso;
  cuentaDestino: string;
  puntajeScore: number;
  probabilidadIncumplimiento?: number | null;
  resultadoScoring: ResultadoScoring;
  buroEstado?: BuroEstado;
  modeloVersion?: string | null;
  shapValues?: ShapContribution[];
  fuentesResumen?: Record<string, unknown>;
  alertaFraude?: AlertaFraudeResumen | null;
  bonificacionEducacion?: number;
  solicitudIniciadaEn?: Date;
  actorId?: string;
  actorRol?: string;
  correlationId?: string;
}

export interface AprobarManualCommand {
  analistaId: string;
  analistaRol?: string;
  fondoId?: string;
  tasaAnualBase?: number;
  bonificacionTasa?: number;
  comentario?: string;
  correlationId?: string;
}

export interface RechazarManualCommand {
  analistaId: string;
  analistaRol?: string;
  motivo: string;
  correlationId?: string;
}

export function calcularTasaAnualBase(puntajeScore: number): number {
  if (puntajeScore >= 760) return 14.0;
  if (puntajeScore >= 700) return 17.5;
  if (puntajeScore >= 640) return 21.0;
  if (puntajeScore >= 580) return 25.0;
  return 29.0;
}

export function calcularTasaFinal(tasaBase: number, bonificacionEducacion: number): {
  bonificacionAplicada: number;
  tasaFinal: number;
} {
  const bonif = Math.max(0, Math.min(MAX_EDUCATION_BONUS, Number(bonificacionEducacion || 0)));
  const rawFinal = Math.max(MIN_ANNUAL_RATE, tasaBase - bonif);
  return {
    bonificacionAplicada: Number(bonif.toFixed(2)),
    tasaFinal: Number(rawFinal.toFixed(2)),
  };
}

export function seleccionarFondoPorDefecto(montoUsd: number): string {
  return montoUsd > 1500 ? 'fondo-latam-02' : 'fondo-andino-01';
}

export function evaluarReglasEscalamiento(params: {
  montoUsd: number;
  resultadoScoring: ResultadoScoring;
  buroEstado: BuroEstado;
  alertaFraude?: AlertaFraudeResumen | null;
}): string[] {
  const motivos: string[] = [];

  if (params.montoUsd > AUTO_APPROVAL_MAX_USD) {
    motivos.push(`MONTO_SUPERIOR_500_USD ($${params.montoUsd.toFixed(2)})`);
  }
  if (params.buroEstado === 'FALLBACK_SIN_BURO') {
    motivos.push('BURO_CAIDO_SIN_CACHE');
  } else if (params.buroEstado === 'CACHE_STALE') {
    motivos.push('BURO_DEGRADADO_CACHE_VENCIDA');
  }
  if (params.alertaFraude && params.alertaFraude.riesgo !== 'BAJO') {
    motivos.push(`ALERTA_FRAUDE_${params.alertaFraude.riesgo}`);
  }
  if (params.resultadoScoring === 'REVISION_MANUAL') {
    motivos.push('SCORING_REQUIERE_REVISION_MANUAL');
  }

  return motivos;
}

export class CreditoAggregate {
  private state: CreditoState | null = null;
  private version = 0;
  private lastEventAt: Date | null = null;
  private uncommittedEvents: CreditoDomainEvent[] = [];

  static rehydrate(events: CreditoDomainEvent[], upToDate?: Date): CreditoAggregate {
    const agg = new CreditoAggregate();
    const sorted = [...events].sort((a, b) => a.version - b.version);

    for (const evt of sorted) {
      if (upToDate && evt.occurredAt.getTime() > upToDate.getTime()) {
        break;
      }
      agg.apply(evt);
      agg.version = evt.version;
      agg.lastEventAt = evt.occurredAt;
    }

    return agg;
  }

  static evaluarSolicitud(cmd: EvaluarSolicitudCommand): CreditoAggregate {
    const agg = new CreditoAggregate();
    const now = new Date();
    const creditoId = cmd.creditoId || crypto.randomUUID();
    const iniciadaEn = cmd.solicitudIniciadaEn ?? now;
    const buroEstado: BuroEstado = cmd.buroEstado ?? 'OK';
    const tasaBase = calcularTasaAnualBase(cmd.puntajeScore);
    const { bonificacionAplicada, tasaFinal } = calcularTasaFinal(
      tasaBase,
      cmd.bonificacionEducacion ?? 0,
    );
    const fondoId = cmd.fondoId || seleccionarFondoPorDefecto(cmd.montoUsd);

    // Event 1: CREDITO_SOLICITADO
    agg.record({
      eventType: 'CREDITO_SOLICITADO',
      occurredAt: iniciadaEn,
      actorId: cmd.actorId ?? cmd.solicitanteId,
      actorRol: cmd.actorRol ?? 'SOLICITANTE',
      correlationId: cmd.correlationId ?? creditoId,
      payload: {
        creditoId,
        solicitudId: cmd.solicitudId,
        solicitanteId: cmd.solicitanteId,
        nombreSolicitante: cmd.nombreSolicitante ?? null,
        documentoSolicitante: cmd.documentoSolicitante ?? null,
        documentoHash: cmd.documentoHash ?? null,
        fondoId,
        montoUsd: cmd.montoUsd,
        plazoMeses: cmd.plazoMeses,
        canalDesembolso: cmd.canalDesembolso,
        cuentaDestino: cmd.cuentaDestino,
        solicitudIniciadaEn: iniciadaEn.toISOString(),
      },
    });

    // Event 2: SCORING_EVALUADO
    const scoringAt = new Date(Math.max(iniciadaEn.getTime() + 1, now.getTime()));
    agg.record({
      eventType: 'SCORING_EVALUADO',
      occurredAt: scoringAt,
      actorId: cmd.actorId ?? 'ms-scoring',
      actorRol: cmd.actorRol ?? 'SYSTEM',
      correlationId: cmd.correlationId ?? creditoId,
      payload: {
        puntajeScore: cmd.puntajeScore,
        probabilidadIncumplimiento: cmd.probabilidadIncumplimiento ?? null,
        resultadoScoring: cmd.resultadoScoring,
        buroEstado,
        modeloVersion: cmd.modeloVersion ?? 'v1.0',
        shapValues: cmd.shapValues ?? [],
        fuentesResumen: cmd.fuentesResumen ?? {},
        alertaFraude: cmd.alertaFraude ?? null,
        tasaAnualBase: tasaBase,
        bonificacionTasa: bonificacionAplicada,
        tasaAnualFinal: tasaFinal,
      },
    });

    // Event 3: Apply decision rules (Auto-Approve / Escalate to Manual Review / Reject)
    const decisionAt = new Date(Math.max(scoringAt.getTime() + 1, Date.now()));
    const tiempoTotalMs = Math.max(1, decisionAt.getTime() - iniciadaEn.getTime());
    const motivosEscalamiento = evaluarReglasEscalamiento({
      montoUsd: cmd.montoUsd,
      resultadoScoring: cmd.resultadoScoring,
      buroEstado,
      alertaFraude: cmd.alertaFraude,
    });

    const hasSevereFraud = cmd.alertaFraude && cmd.alertaFraude.riesgo !== 'BAJO';
    const hasDegradedBuro = buroEstado === 'FALLBACK_SIN_BURO' || buroEstado === 'CACHE_STALE';

    if (cmd.resultadoScoring === 'RECHAZADO' && !hasSevereFraud && !hasDegradedBuro) {
      agg.record({
        eventType: 'CREDITO_RECHAZADO',
        occurredAt: decisionAt,
        actorId: 'motor-reglas',
        actorRol: 'SYSTEM',
        correlationId: cmd.correlationId ?? creditoId,
        payload: {
          motivo: `Rechazo automático por puntaje insuficiente (${cmd.puntajeScore})`,
          revisadoPor: null,
          tiempoTotalMs,
        },
      });
    } else if (
      motivosEscalamiento.length === 0 &&
      cmd.montoUsd <= AUTO_APPROVAL_MAX_USD &&
      cmd.resultadoScoring === 'APROBADO'
    ) {
      agg.record({
        eventType: 'CREDITO_APROBADO_AUTO',
        occurredAt: decisionAt,
        actorId: 'motor-reglas',
        actorRol: 'SYSTEM',
        correlationId: cmd.correlationId ?? creditoId,
        payload: {
          fondoId,
          tasaAnualBase: tasaBase,
          bonificacionTasa: bonificacionAplicada,
          tasaAnualFinal: tasaFinal,
          tiempoTotalMs,
          slaCumplido: tiempoTotalMs < AUTO_APPROVAL_SLA_MS,
        },
      });
    } else {
      const motivos =
        motivosEscalamiento.length > 0
          ? motivosEscalamiento
          : ['REVISION_ANALISTA_REQUERIDA'];
      agg.record({
        eventType: 'ESCALADO_REVISION_MANUAL',
        occurredAt: decisionAt,
        actorId: 'motor-reglas',
        actorRol: 'SYSTEM',
        correlationId: cmd.correlationId ?? creditoId,
        payload: {
          motivosEscalamiento: motivos,
          tiempoHastaEscalamientoMs: tiempoTotalMs,
        },
      });
    }

    return agg;
  }

  public aprobarManualmente(cmd: AprobarManualCommand): void {
    const current = this.requireState();
    if (current.estado !== 'EN_REVISION_MANUAL' && current.estado !== 'PENDIENTE') {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        `No se puede aprobar manualmente un crédito en estado ${current.estado}`,
        409,
        { creditoId: current.creditoId, estadoActual: current.estado },
      );
    }

    const now = new Date();
    const tasaBase = cmd.tasaAnualBase ?? current.tasaAnualBase;
    const bonifInput = cmd.bonificacionTasa ?? current.bonificacionTasa;
    const { bonificacionAplicada, tasaFinal } = calcularTasaFinal(tasaBase, bonifInput);
    const fondoId = cmd.fondoId ?? current.fondoId;
    const tiempoTotalMs = Math.max(1, now.getTime() - current.solicitudIniciadaEn.getTime());

    this.record({
      eventType: 'CREDITO_APROBADO_MANUAL',
      occurredAt: now,
      actorId: cmd.analistaId,
      actorRol: cmd.analistaRol ?? 'ANALISTA',
      correlationId: cmd.correlationId ?? current.creditoId,
      payload: {
        revisadoPor: cmd.analistaId,
        comentarioAnalista: cmd.comentario ?? null,
        fondoId,
        tasaAnualBase: tasaBase,
        bonificacionTasa: bonificacionAplicada,
        tasaAnualFinal: tasaFinal,
        tiempoTotalMs,
      },
    });
  }

  public rechazarManualmente(cmd: RechazarManualCommand): void {
    const current = this.requireState();
    if (current.estado !== 'EN_REVISION_MANUAL' && current.estado !== 'PENDIENTE') {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        `No se puede rechazar manualmente un crédito en estado ${current.estado}`,
        409,
        { creditoId: current.creditoId, estadoActual: current.estado },
      );
    }

    const now = new Date();
    const tiempoTotalMs = Math.max(1, now.getTime() - current.solicitudIniciadaEn.getTime());

    this.record({
      eventType: 'CREDITO_RECHAZADO',
      occurredAt: now,
      actorId: cmd.analistaId,
      actorRol: cmd.analistaRol ?? 'ANALISTA',
      correlationId: cmd.correlationId ?? current.creditoId,
      payload: {
        motivo: cmd.motivo,
        revisadoPor: cmd.analistaId,
        tiempoTotalMs,
      },
    });
  }

  public registrarScoringExterno(
    payload: ScoringDecisionPayload,
    externalEventId?: string,
    correlationId?: string,
  ): void {
    const current = this.requireState();
    const tasaBase = calcularTasaAnualBase(payload.puntaje);
    const { bonificacionAplicada, tasaFinal } = calcularTasaFinal(
      tasaBase,
      current.bonificacionTasa,
    );

    this.record({
      eventType: 'SCORING_EVALUADO',
      occurredAt: new Date(),
      actorId: 'ms-scoring',
      actorRol: 'SYSTEM',
      correlationId: correlationId ?? current.creditoId,
      externalEventId: externalEventId ?? null,
      payload: {
        puntajeScore: payload.puntaje,
        probabilidadIncumplimiento: payload.probabilidadIncumplimiento,
        resultadoScoring: payload.resultado,
        buroEstado: payload.buroEstado,
        modeloVersion: payload.modeloVersion,
        shapValues: payload.shapValues,
        fuentesResumen: payload.variablesEntrada,
        alertaFraude: current.alertaFraude,
        tasaAnualBase: tasaBase,
        bonificacionTasa: bonificacionAplicada,
        tasaAnualFinal: tasaFinal,
      },
    });
  }

  public registrarAcuerdoCobranza(
    payload: CobranzaAcuerdoCreadoPayload,
    externalEventId?: string,
    correlationId?: string,
  ): void {
    const current = this.requireState();
    this.record({
      eventType: 'ACUERDO_COBRANZA_REGISTRADO',
      occurredAt: new Date(),
      actorId: payload.gestorId,
      actorRol: 'GESTOR_COBRANZA',
      correlationId: correlationId ?? current.creditoId,
      externalEventId: externalEventId ?? null,
      payload: {
        acuerdoId: payload.acuerdoId,
        tipo: payload.tipo,
        gestorId: payload.gestorId,
        detalle: payload.detalle,
      },
    });
  }

  public registrarReestructuracion(
    payload: CreditoReestructuradoPayload,
    externalEventId?: string,
    correlationId?: string,
  ): void {
    const current = this.requireState();
    this.record({
      eventType: 'CREDITO_REESTRUCTURADO',
      occurredAt: new Date(),
      actorId: payload.gestorId,
      actorRol: 'GESTOR_COBRANZA',
      correlationId: correlationId ?? current.creditoId,
      externalEventId: externalEventId ?? null,
      payload: {
        acuerdoId: payload.acuerdoId,
        nuevoPlazoMeses: payload.nuevoPlazoMeses,
        nuevaTasaAnual: payload.nuevaTasaAnual,
        gestorId: payload.gestorId,
      },
    });
  }

  public getState(): CreditoState | null {
    return this.state ? { ...this.state } : null;
  }

  public requireState(): CreditoState {
    if (!this.state) {
      throw new AppError('CREDITO_NOT_FOUND', 'El agregado de crédito no ha sido inicializado', 404);
    }
    return this.state;
  }

  public getVersion(): number {
    return this.version;
  }

  public getBaseVersion(): number {
    return this.version - this.uncommittedEvents.length;
  }

  public getUncommittedEvents(): CreditoDomainEvent[] {
    return [...this.uncommittedEvents];
  }

  public clearUncommittedEvents(): void {
    this.uncommittedEvents = [];
  }

  private record(
    input: Omit<CreditoDomainEvent, 'version'>,
  ): void {
    const nextVersion = this.version + 1;
    const minMs = this.lastEventAt ? this.lastEventAt.getTime() + 1 : 0;
    const occurredAt = new Date(Math.max(input.occurredAt.getTime(), minMs));
    const evt: CreditoDomainEvent = {
      ...input,
      occurredAt,
      version: nextVersion,
    };
    this.apply(evt);
    this.version = nextVersion;
    this.lastEventAt = occurredAt;
    this.uncommittedEvents.push(evt);
  }

  private apply(evt: CreditoDomainEvent): void {
    const p = evt.payload;

    switch (evt.eventType) {
      case 'CREDITO_SOLICITADO': {
        this.state = {
          creditoId: String(p.creditoId),
          solicitudId: String(p.solicitudId),
          solicitanteId: String(p.solicitanteId),
          nombreSolicitante: (p.nombreSolicitante as string | null) ?? null,
          documentoSolicitante: (p.documentoSolicitante as string | null) ?? null,
          documentoHash: (p.documentoHash as string | null) ?? null,
          fondoId: String(p.fondoId || 'fondo-andino-01'),
          montoUsd: Number(p.montoUsd),
          plazoMeses: Number(p.plazoMeses),
          tasaAnualBase: 21.0,
          bonificacionTasa: 0,
          tasaAnualFinal: 21.0,
          canalDesembolso: p.canalDesembolso as CanalDesembolso,
          cuentaDestino: String(p.cuentaDestino),
          estado: 'PENDIENTE',
          aprobacionAutomatica: false,
          requiereRevisionManual: false,
          motivosEscalamiento: [],
          puntajeScore: 0,
          probabilidadIncumplimiento: null,
          resultadoScoring: 'REVISION_MANUAL',
          buroEstado: 'OK',
          modeloVersion: null,
          shapValues: [],
          fuentesResumen: {},
          alertaFraude: null,
          acuerdosCobranza: [],
          motivoRechazo: null,
          revisadoPor: null,
          comentarioAnalista: null,
          tiempoTotalMs: null,
          solicitudIniciadaEn: p.solicitudIniciadaEn
            ? new Date(String(p.solicitudIniciadaEn))
            : evt.occurredAt,
          decididoEn: null,
          version: evt.version,
        };
        break;
      }

      case 'SCORING_EVALUADO': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          puntajeScore: Number(p.puntajeScore),
          probabilidadIncumplimiento:
            p.probabilidadIncumplimiento === null || p.probabilidadIncumplimiento === undefined
              ? null
              : Number(p.probabilidadIncumplimiento),
          resultadoScoring: p.resultadoScoring as ResultadoScoring,
          buroEstado: (p.buroEstado as BuroEstado) ?? 'OK',
          modeloVersion: (p.modeloVersion as string | null) ?? null,
          shapValues: (p.shapValues as ShapContribution[]) ?? [],
          fuentesResumen: (p.fuentesResumen as Record<string, unknown>) ?? {},
          alertaFraude: (p.alertaFraude as AlertaFraudeResumen | null) ?? null,
          tasaAnualBase: Number(p.tasaAnualBase ?? this.state.tasaAnualBase),
          bonificacionTasa: Number(p.bonificacionTasa ?? this.state.bonificacionTasa),
          tasaAnualFinal: Number(p.tasaAnualFinal ?? this.state.tasaAnualFinal),
          version: evt.version,
        };
        break;
      }

      case 'ESCALADO_REVISION_MANUAL': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          estado: 'EN_REVISION_MANUAL',
          aprobacionAutomatica: false,
          requiereRevisionManual: true,
          motivosEscalamiento: (p.motivosEscalamiento as string[]) ?? [],
          version: evt.version,
        };
        break;
      }

      case 'CREDITO_APROBADO_AUTO': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          estado: 'APROBADO',
          aprobacionAutomatica: true,
          requiereRevisionManual: false,
          fondoId: String(p.fondoId ?? this.state.fondoId),
          tasaAnualBase: Number(p.tasaAnualBase ?? this.state.tasaAnualBase),
          bonificacionTasa: Number(p.bonificacionTasa ?? this.state.bonificacionTasa),
          tasaAnualFinal: Number(p.tasaAnualFinal ?? this.state.tasaAnualFinal),
          tiempoTotalMs: Number(p.tiempoTotalMs ?? 0),
          decididoEn: evt.occurredAt,
          version: evt.version,
        };
        break;
      }

      case 'CREDITO_APROBADO_MANUAL': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          estado: 'APROBADO',
          aprobacionAutomatica: false,
          requiereRevisionManual: false,
          fondoId: String(p.fondoId ?? this.state.fondoId),
          tasaAnualBase: Number(p.tasaAnualBase ?? this.state.tasaAnualBase),
          bonificacionTasa: Number(p.bonificacionTasa ?? this.state.bonificacionTasa),
          tasaAnualFinal: Number(p.tasaAnualFinal ?? this.state.tasaAnualFinal),
          revisadoPor: (p.revisadoPor as string | null) ?? evt.actorId ?? null,
          comentarioAnalista: (p.comentarioAnalista as string | null) ?? null,
          tiempoTotalMs: Number(p.tiempoTotalMs ?? 0),
          decididoEn: evt.occurredAt,
          version: evt.version,
        };
        break;
      }

      case 'CREDITO_RECHAZADO': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          estado: 'RECHAZADO',
          aprobacionAutomatica: false,
          requiereRevisionManual: false,
          motivoRechazo: String(p.motivo ?? 'Rechazado'),
          revisadoPor: (p.revisadoPor as string | null) ?? null,
          tiempoTotalMs:
            p.tiempoTotalMs !== undefined ? Number(p.tiempoTotalMs) : this.state.tiempoTotalMs,
          decididoEn: evt.occurredAt,
          version: evt.version,
        };
        break;
      }

      case 'ACUERDO_COBRANZA_REGISTRADO': {
        if (!this.state) return;
        const nuevoAcuerdo: AcuerdoResumen = {
          acuerdoId: String(p.acuerdoId),
          tipo: p.tipo as 'ACUERDO_PAGO' | 'REESTRUCTURACION',
          gestorId: String(p.gestorId),
          detalle: String(p.detalle ?? ''),
          registradoEn: evt.occurredAt.toISOString(),
        };
        this.state = {
          ...this.state,
          acuerdosCobranza: [...this.state.acuerdosCobranza, nuevoAcuerdo],
          version: evt.version,
        };
        break;
      }

      case 'CREDITO_REESTRUCTURADO': {
        if (!this.state) return;
        this.state = {
          ...this.state,
          estado: 'REESTRUCTURADO',
          plazoMeses: Number(p.nuevoPlazoMeses ?? this.state.plazoMeses),
          tasaAnualFinal: Number(p.nuevaTasaAnual ?? this.state.tasaAnualFinal),
          version: evt.version,
        };
        break;
      }
    }
  }
}
