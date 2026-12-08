import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.CREDITO_APROBADO, TOPICS.CREDITO_DESEMBOLSADO, TOPICS.COBRANZA_PAGO_REGISTRADO, TOPICS.COBRANZA_CUOTA_VENCIDA];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-inversionistas-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-inversionistas] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-09 - I5): route incoming event to domain service
    },
  );
}
