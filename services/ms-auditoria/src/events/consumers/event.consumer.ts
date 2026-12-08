import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';

const SUBSCRIBED_TOPICS: TopicName[] = [TOPICS.SCORING_DECISION, TOPICS.CREDITO_APROBADO, TOPICS.CREDITO_RECHAZADO];

export async function startConsumers(): Promise<void> {
  if (SUBSCRIBED_TOPICS.length === 0) return;

  await eventBus.subscribe(
    'ms-auditoria-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      console.log(`[ms-auditoria] received event ${envelope.eventType} (${envelope.eventId})`);
      // TODO (HU-12 - I2): route incoming event to domain service
    },
  );
}
