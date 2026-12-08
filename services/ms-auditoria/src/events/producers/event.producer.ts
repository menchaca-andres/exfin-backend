import { EventBus, TOPICS, type TopicName } from '@neolend/shared';

export const eventBus = new EventBus('ms-auditoria');

/**
 * Planned outgoing topics for ms-auditoria: none
 */
export async function publishDomainEvent<T>(
  topic: TopicName,
  payload: T,
  options?: { key?: string; correlationId?: string; eventId?: string },
) {
  return eventBus.publish(topic, payload, options);
}

export { TOPICS };
