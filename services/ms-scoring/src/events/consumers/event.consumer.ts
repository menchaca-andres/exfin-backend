import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.EDUCACION_NIVEL];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-scoring-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-scoring] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-04 / HU-05 - I3): route incoming event to domain service
    },
  );
}
