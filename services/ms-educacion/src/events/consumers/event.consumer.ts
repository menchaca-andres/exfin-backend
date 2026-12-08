import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-educacion-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-educacion] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-11 - I5): route incoming event to domain service
    },
  );
}
