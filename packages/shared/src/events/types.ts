import type { TopicName } from './topics';
import type { Segmento } from '../catalogo-demo';
import type { VariableModelo } from '../variables-modelo';

export type CanalDesembolso = 'BILLETERA' | 'BANCO' | 'CORRESPONSAL';
export type NivelRiesgoFraude = 'BAJO' | 'MEDIO' | 'ALTO';
export type ResultadoScoring = 'APROBADO' | 'REVISION_MANUAL' | 'RECHAZADO';
export type EstadoBuro = 'OK' | 'CACHE_FRESH' | 'CACHE_STALE' | 'FALLBACK_SIN_BURO';

export interface EventEnvelope<T = unknown> {
  eventId: string;
  eventType: TopicName;
  /** Versión del esquema del evento. Hoy siempre 1. */
  version: 1;
  occurredAt: string;
  correlationId: string;
  producer: string;
  payload: T;
}

export interface MetadataDemografica {
  sexo?: string;
  edad?: number;
  zona?: string;
}

export interface ShapContribution {
  variable: string;
  valor: number;
  promedio: number;
  peso: number;
  contribucion: number;
}

export interface ScoringDecisionPayload {
  evaluacionId?: string;
  solicitudId: string;
  solicitanteId: string;
  documentoHash: string;
  modeloVersion: string;
  modeloSlot: 'BLUE' | 'GREEN';
  /** Nombre de variable -> valor. ms-scoring define sus nombres; VariableModelo es la referencia de I1. */
  variablesEntrada: Record<string, number>;
  pesosModelo: Record<string, number>;
  intercepto?: number;
  shapValues: ShapContribution[];
  puntaje: number;
  probabilidadIncumplimiento: number;
  resultado: ResultadoScoring;
  buroEstado: EstadoBuro;
  metadataDemografica?: MetadataDemografica;
  latenciaMs: number;
}

export interface CreditoAprobadoPayload {
  creditoId: string;
  solicitudId: string;
  solicitanteId: string;
  fondoId: string;
  montoUsd: number;
  plazoMeses: number;
  tasaAnualBase: number;
  bonificacionTasa: number;
  tasaAnualFinal: number;
  puntajeScore: number;
  aprobacionAutomatica: boolean;
  /** 'AUTOMATICO' o el id del analista que aprobó. */
  aprobadoPor: 'AUTOMATICO' | string;
  segmento: Segmento;
  canalDesembolso: CanalDesembolso;
  cuentaDestino: string;
  tiempoTotalMs: number;
}

export interface CreditoRechazadoPayload {
  creditoId: string;
  solicitudId: string;
  solicitanteId: string;
  motivo: string;
  revisadoPor?: string;
}

export interface CreditoReestructuradoPayload {
  creditoId: string;
  acuerdoId: string;
  nuevoPlazoMeses: number;
  nuevaTasaAnual: number;
  gestorId: string;
}

export interface CreditoDesembolsadoPayload {
  desembolsoId: string;
  creditoId: string;
  solicitudId: string;
  solicitanteId: string;
  fondoId: string;
  montoUsd: number;
  plazoMeses: number;
  tasaAnualFinal: number;
  canal: CanalDesembolso;
  referenciaUnica: string;
  codigoRetiro?: string;
  codigoVenceEn?: string;
}

export interface DesembolsoFallidoPayload {
  desembolsoId: string;
  creditoId: string;
  canal: CanalDesembolso;
  intentos: number;
  motivo: string;
}

export interface CobranzaCuotaVencidaPayload {
  creditoId: string;
  cuotaId: string;
  numeroCuota: number;
  diasMora: number;
  montoVencidoUsd: number;
  reportadoBuro: boolean;
}

export interface CobranzaAcuerdoCreadoPayload {
  creditoId: string;
  acuerdoId: string;
  tipo: 'ACUERDO_PAGO' | 'REESTRUCTURACION';
  gestorId: string;
  detalle: string;
}

export interface CobranzaPagoRegistradoPayload {
  creditoId: string;
  cuotaId: string;
  montoPagadoUsd: number;
  saldoRestanteUsd: number;
}

export interface FraudeAlertaPayload {
  alertaId: string;
  solicitudId: string;
  solicitanteId?: string;
  documentoHash: string;
  riesgo: NivelRiesgoFraude;
  motivos: string[];
  similitudBiometrica: number;
}

export interface EducacionNivelPayload {
  solicitanteId: string;
  nivel: number;
  puntos: number;
  bonificacionTasa: number;
  cursosCompletados: number;
}
