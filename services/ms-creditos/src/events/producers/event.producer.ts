import { EventBus, TOPICS, type TopicName } from '@neolend/shared';

export const eventBus = new EventBus('ms-creditos');

/**
 * Planned outgoing topics for ms-creditos: TOPICS.CREDITO_APROBADO, TOPICS.CREDITO_RECHAZADO
 */
export async function publishDomainEvent<T>(
  topic: TopicName,
  payload: T,
  options?: { key?: string; correlationId?: string; eventId?: string },
) {
  return eventBus.publish(topic, payload, options);
}

export { TOPICS };
