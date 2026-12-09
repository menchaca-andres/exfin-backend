import crypto from 'node:crypto';
import {
  Kafka,
  logLevel,
  type Consumer,
  type EachMessagePayload,
  type Producer,
} from 'kafkajs';
import type { TopicName } from './topics';
import type { EventEnvelope } from './types';

export function parseKafkaBrokers(brokersEnv?: string): string[] {
  const raw = brokersEnv || process.env.KAFKA_BROKERS || 'localhost:19092';
  return raw
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);
}

export function createKafkaClient(clientId: string, brokers?: string[]): Kafka {
  return new Kafka({
    clientId,
    brokers: brokers ?? parseKafkaBrokers(),
    logLevel: logLevel.WARN,
    retry: {
      initialRetryTime: 500,
      retries: 10,
    },
  });
}

/**
 * Clave de partición: el primer campo de `payload` cuyo nombre termina en "Id" (por ejemplo creditoId).
 * Así todos los eventos de un mismo agregado caen en la misma partición y llegan en orden.
 */
export function clavePorDefecto(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  for (const [campo, valor] of Object.entries(payload as Record<string, unknown>)) {
    if (campo.endsWith('Id') && typeof valor === 'string' && valor) return valor;
  }
  return undefined;
}

/**
 * Registro de eventos ya procesados, para descartar duplicados.
 * Por defecto se usa uno en memoria; un servicio puede pasar uno respaldado por su base
 * (tabla evento_procesado con eventId como PK) para que sobreviva a reinicios.
 */
export interface RegistroProcesados {
  yaProcesado(eventId: string): Promise<boolean>;
  marcarProcesado(eventId: string): Promise<void>;
}

export class RegistroProcesadosMemoria implements RegistroProcesados {
  private readonly ids = new Set<string>();
  constructor(private readonly maximo = 10_000) {}
  async yaProcesado(eventId: string): Promise<boolean> {
    return this.ids.has(eventId);
  }
  async marcarProcesado(eventId: string): Promise<void> {
    this.ids.add(eventId);
    if (this.ids.size > this.maximo) {
      const primero = this.ids.values().next().value;
      if (primero !== undefined) this.ids.delete(primero);
    }
  }
}

export class EventBus {
  private readonly kafka: Kafka;
  private readonly serviceName: string;
  private producer: Producer | null = null;
  private consumers: Consumer[] = [];

  constructor(serviceName: string, brokers?: string[]) {
    this.serviceName = serviceName;
    this.kafka = createKafkaClient(serviceName, brokers);
  }

  async connectProducer(): Promise<Producer> {
    if (!this.producer) {
      this.producer = this.kafka.producer();
      await this.producer.connect();
    }
    return this.producer;
  }

  async publish<T>(
    topic: TopicName,
    payload: T,
    options?: { key?: string; correlationId?: string; eventId?: string },
  ): Promise<EventEnvelope<T>> {
    const producer = await this.connectProducer();
    const envelope: EventEnvelope<T> = {
      eventId: options?.eventId ?? crypto.randomUUID(),
      eventType: topic,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId: options?.correlationId ?? crypto.randomUUID(),
      producer: this.serviceName,
      payload,
    };

    await producer.send({
      topic,
      messages: [
        {
          key: options?.key ?? clavePorDefecto(payload) ?? envelope.correlationId,
          value: JSON.stringify(envelope),
          headers: {
            'x-event-id': envelope.eventId,
            'x-event-type': envelope.eventType,
            'x-correlation-id': envelope.correlationId,
          },
        },
      ],
    });

    return envelope;
  }

  async subscribe<T = unknown>(
    groupId: string,
    topics: TopicName[],
    handler: (
      envelope: EventEnvelope<T>,
      raw: EachMessagePayload,
    ) => Promise<void>,
    options?: { fromBeginning?: boolean; registro?: RegistroProcesados },
  ): Promise<Consumer> {
    const registro = options?.registro ?? new RegistroProcesadosMemoria();
    const consumer = this.kafka.consumer({ groupId });
    await consumer.connect();

    for (const topic of topics) {
      await consumer.subscribe({
        topic,
        fromBeginning: options?.fromBeginning ?? false,
      });
    }

    await consumer.run({
      eachMessage: async (raw) => {
        const valueStr = raw.message.value?.toString('utf8');
        if (!valueStr) return;
        try {
          const envelope = JSON.parse(valueStr) as EventEnvelope<T>;
          if (envelope.eventId && (await registro.yaProcesado(envelope.eventId))) {
            console.log(`[${this.serviceName}] Evento duplicado descartado ${envelope.eventId}`);
            return;
          }
          await handler(envelope, raw);
          if (envelope.eventId) await registro.marcarProcesado(envelope.eventId);
        } catch (err) {
          console.error(
            `[${this.serviceName}] Failed processing event on ${raw.topic}:`,
            err,
          );
        }
      },
    });

    this.consumers.push(consumer);
    return consumer;
  }

  async disconnect(): Promise<void> {
    if (this.producer) {
      await this.producer.disconnect();
      this.producer = null;
    }
    await Promise.all(this.consumers.map((c) => c.disconnect()));
    this.consumers = [];
  }
}
