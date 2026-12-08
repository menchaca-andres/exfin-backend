import { z } from 'zod';

export const adelantarRelojSchema = z.object({
  dias: z.coerce.number().int().min(1).max(120).default(15),
});

export const acuerdoCobranzaSchema = z.object({
  creditoId: z.string().min(2).max(100),
  tipo: z.enum(['ACUERDO_PAGO', 'REESTRUCTURACION']).default('ACUERDO_PAGO'),
  nuevoPlazoMeses: z.coerce.number().int().min(1).max(36),
  nuevaTasaAnual: z.coerce.number().min(1).max(40).default(14),
  detalle: z.string().min(5).max(500),
});
