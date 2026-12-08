import {
  TOPICS,
  type CobranzaAcuerdoCreadoPayload,
  type CreditoReestructuradoPayload,
  type EducacionNivelPayload,
  type ScoringDecisionPayload,
  type TopicName,
} from '@neolend/shared';
import { eventBus } from '../producers/event.producer';
import { CreditoService } from '../../services/credito.service';

const SUBSCRIBED_TOPICS: TopicName[] = [
  TOPICS.EDUCACION_NIVEL,
  TOPICS.SCORING_DECISION,
  TOPICS.CREDITO_REESTRUCTURADO,
  TOPICS.COBRANZA_ACUERDO_CREADO,
];

const creditoService = new CreditoService();

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-creditos-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-creditos] received event ${envelope.eventType} (${envelope.eventId})`);

      switch (envelope.eventType) {
        case TOPICS.EDUCACION_NIVEL: {
          await creditoService.registrarBeneficioEducacion(
            envelope.payload as EducacionNivelPayload,
          );
          break;
        }
        case TOPICS.SCORING_DECISION: {
          await creditoService.manejarScoringDecision(
            envelope.payload as ScoringDecisionPayload,
            envelope.eventId,
            envelope.correlationId,
          );
          break;
        }
        case TOPICS.COBRANZA_ACUERDO_CREADO: {
          await creditoService.manejarAcuerdoCobranza(
            envelope.payload as CobranzaAcuerdoCreadoPayload,
            envelope.eventId,
            envelope.correlationId,
          );
          break;
        }
        case TOPICS.CREDITO_REESTRUCTURADO: {
          await creditoService.manejarCreditoReestructurado(
            envelope.payload as CreditoReestructuradoPayload,
            envelope.eventId,
            envelope.correlationId,
          );
          break;
        }
      }
    },
  );
}
