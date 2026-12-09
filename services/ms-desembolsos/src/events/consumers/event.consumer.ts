import {
  TOPICS,
  type CreditoAprobadoPayload,
  type TopicName,
} from '@neolend/shared';
import { eventBus } from '../producers/event.producer';
import { DesembolsoService } from '../../services/desembolso.service';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.CREDITO_APROBADO];
const desembolsoService = new DesembolsoService();

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-desembolsos-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-desembolsos] received event ${envelope.eventType} (${envelope.eventId})`);

      if (envelope.eventType === TOPICS.CREDITO_APROBADO) {
        const payload = envelope.payload as CreditoAprobadoPayload;
        const result = await desembolsoService.procesarDesdeCreditoAprobado(
          payload,
          envelope.correlationId,
        );
        console.log(
          `[ms-desembolsos] credito=${payload.creditoId} estado=${result.desembolso.estado} idempotent=${result.idempotentHit}`,
        );
      }
    },
  );
}
