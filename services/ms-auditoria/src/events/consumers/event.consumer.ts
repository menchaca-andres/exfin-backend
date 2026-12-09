import { TOPICS, type TopicName } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';
import { AuditoriaService } from '../../services/auditoria.service';

const SUBSCRIBED_TOPICS: TopicName[] = [
  TOPICS.SCORING_DECISION,
  TOPICS.CREDITO_APROBADO,
  TOPICS.CREDITO_RECHAZADO,
];

const auditoriaService = new AuditoriaService();

export async function startConsumers(): Promise<void> {
  await eventBus.subscribe(
    'ms-auditoria-group',
    SUBSCRIBED_TOPICS,
    async (envelope) => {
      await auditoriaService.procesarEventoKafka(envelope);
      console.log(
        `[ms-auditoria] Signed & chained event ${envelope.eventType} (${envelope.eventId})`,
      );
    },
    { fromBeginning: true },
  );
}
