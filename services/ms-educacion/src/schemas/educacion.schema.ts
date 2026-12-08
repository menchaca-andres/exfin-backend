import { z } from 'zod';

export const evaluarQuizSchema = z.object({
  solicitanteId: z.string().min(1).max(100).optional(),
  respuestas: z.array(z.number().int().min(0).max(10)).min(1),
});
