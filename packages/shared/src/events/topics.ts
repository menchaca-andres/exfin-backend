export const TOPICS = {
  SCORING_DECISION: 'scoring.decision',
  CREDITO_APROBADO: 'credito.aprobado',
  CREDITO_RECHAZADO: 'credito.rechazado',
  CREDITO_REESTRUCTURADO: 'credito.reestructurado',
  CREDITO_DESEMBOLSADO: 'credito.desembolsado',
  DESEMBOLSO_FALLIDO: 'desembolso.fallido',
  COBRANZA_CUOTA_VENCIDA: 'cobranza.cuota_vencida',
  COBRANZA_ACUERDO_CREADO: 'cobranza.acuerdo_creado',
  COBRANZA_PAGO_REGISTRADO: 'cobranza.pago_registrado',
  FRAUDE_ALERTA: 'fraude.alerta',
  EDUCACION_NIVEL: 'educacion.nivel',
} as const;

export type TopicName = (typeof TOPICS)[keyof typeof TOPICS];
