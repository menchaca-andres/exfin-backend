import { EventBus, TOPICS, type TopicName } from '@neolend/shared';

export const eventBus = new EventBus('ms-cobranza');

/**
 * Planned outgoing topics for ms-cobranza: TOPICS.COBRANZA_CUOTA_VENCIDA, TOPICS.COBRANZA_ACUERDO_CREADO, TOPICS.COBRANZA_PAGO_REGISTRADO, TOPICS.CREDITO_REESTRUCTURADO
 */
export async function publishDomainEvent<T>(
  topic: TopicName,
  payload: T,
  options?: { key?: string; correlationId?: string; eventId?: string },
) {
  return eventBus.publish(topic, payload, options);
}

export { TOPICS };
