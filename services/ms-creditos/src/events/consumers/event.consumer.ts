import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.EDUCACION_NIVEL, TOPICS.CREDITO_REESTRUCTURADO, TOPICS.COBRANZA_ACUERDO_CREADO];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-creditos-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-creditos] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-06 - I4): route incoming event to domain service
    },
  );
}
