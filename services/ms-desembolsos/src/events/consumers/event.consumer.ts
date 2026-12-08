import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.CREDITO_APROBADO];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-desembolsos-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-desembolsos] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-07 - I4): route incoming event to domain service
    },
  );
}
