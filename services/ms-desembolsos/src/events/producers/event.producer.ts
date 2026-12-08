import { EventBus, TOPICS, type TopicName } from '@neolend/shared';

export const eventBus = new EventBus('ms-desembolsos');

/**
 * Planned outgoing topics for ms-desembolsos: TOPICS.CREDITO_DESEMBOLSADO, TOPICS.DESEMBOLSO_FALLIDO
 */
export async function publishDomainEvent<T>(
  topic: TopicName,
  payload: T,
  options?: { key?: string; correlationId?: string; eventId?: string },
) {
  return eventBus.publish(topic, payload, options);
}

export { TOPICS };
