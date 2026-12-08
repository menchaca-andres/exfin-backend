import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.CREDITO_DESEMBOLSADO];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-cobranza-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-cobranza] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-08 - I5): route incoming event to domain service
    },
  );
}
