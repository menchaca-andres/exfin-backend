import type { Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '@neolend/shared';
import { DesembolsoService } from '../services/desembolso.service';

export const ejecutarDesembolsoSchema = z.object({
  creditoId: z.string().uuid(),
  solicitudId: z.string().min(1),
  solicitanteId: z.string().min(1),
  fondoId: z.string().min(1).default('fondo-andino-01'),
  montoUsd: z.number().positive(),
  plazoMeses: z.number().int().min(1),
  tasaAnualBase: z.number().min(0).optional().default(18),
  bonificacionTasa: z.number().min(0).optional().default(0),
  tasaAnualFinal: z.number().min(0),
  puntajeScore: z.number().int().min(300).max(850).optional().default(720),
  aprobacionAutomatica: z.boolean().optional().default(false),
  canalDesembolso: z.enum(['BILLETERA', 'BANCO', 'CORRESPONSAL']),
  cuentaDestino: z.string().min(3).max(120),
  tiempoTotalMs: z.number().int().min(0).optional().default(0),
});

export const cambiarCanalSchema = z.object({
  nuevoCanal: z.enum(['BILLETERA', 'BANCO', 'CORRESPONSAL']),
  nuevaCuentaDestino: z.string().min(3).max(120),
});

export const listarDesembolsosQuerySchema = z.object({
  estado: z
    .enum(['PENDIENTE', 'PROCESANDO', 'DESEMBOLSADO', 'FALLIDO', 'REQUIERE_CAMBIO_CANAL'])
    .optional(),
  canal: z.enum(['BILLETERA', 'BANCO', 'CORRESPONSAL']).optional(),
  creditoId: z.string().uuid().optional(),
});

export const idParamsSchema = z.object({
  id: z.string().uuid(),
});

export const creditoIdParamsSchema = z.object({
  creditoId: z.string().uuid(),
});

const desembolsoService = new DesembolsoService();

export async function listarDesembolsos(req: AuthenticatedRequest, res: Response) {
  const query = req.query as z.infer<typeof listarDesembolsosQuerySchema>;
  const desembolsos = await desembolsoService.listar(query, req.user);
  res.json({ total: desembolsos.length, desembolsos });
}

export async function obtenerDesembolsoPorId(req: AuthenticatedRequest, res: Response) {
  const desembolso = await desembolsoService.obtenerPorId(req.params.id, req.user);
  res.json({ desembolso });
}

export async function obtenerDesembolsoPorCredito(req: AuthenticatedRequest, res: Response) {
  const desembolso = await desembolsoService.obtenerPorCreditoId(req.params.creditoId, req.user);
  res.json({ desembolso });
}

export async function ejecutarDesembolsoManual(req: AuthenticatedRequest, res: Response) {
  const body = req.body as z.infer<typeof ejecutarDesembolsoSchema>;
  const result = await desembolsoService.procesarDesdeCreditoAprobado(body, body.creditoId);
  res.status(result.idempotentHit ? 200 : 201).json(result);
}

export async function cambiarCanalDesembolso(req: AuthenticatedRequest, res: Response) {
  const body = req.body as z.infer<typeof cambiarCanalSchema>;
  const desembolso = await desembolsoService.cambiarCanalYReintentar(
    req.params.id,
    body,
    req.user,
  );
  res.json({ desembolso });
}

export async function reintentarDesembolso(req: AuthenticatedRequest, res: Response) {
  const desembolso = await desembolsoService.reintentar(req.params.id, req.user);
  res.json({ desembolso });
}
