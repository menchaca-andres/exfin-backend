import { TOPICS } from '@neolend/shared';
import { z } from 'zod';
import { eventBus } from '../producers/event.producer';
import { scoringRepository } from '../../repositories/scoring.repository';

const education = z.object({
  solicitanteId: z.string().min(1), nivel: z.number().int().nonnegative(), puntos: z.number().nonnegative(),
  bonificacionTasa: z.number(), cursosCompletados: z.number().int().nonnegative(),
});

export async function startConsumers(): Promise<void> {
  await eventBus.subscribe(
    'ms-scoring-group',
    [TOPICS.EDUCACION_NIVEL],
    async envelope => {
      const payload = education.parse(envelope.payload);
      const date = new Date(z.string().datetime().parse(envelope.occurredAt));
      await scoringRepository.updateEducation(payload, date);
    },
    { fromBeginning: true },
  );
}
