import type { Response } from 'express';
import { z } from 'zod';
import { type AuthenticatedRequest } from '@neolend/shared';
import { CreditoService } from '../services/credito.service';

const shapContributionSchema = z.object({
  variable: z.string().min(1),
  valor: z.number(),
  promedio: z.number(),
  peso: z.number(),
  contribucion: z.number(),
});

const alertaFraudeSchema = z.object({
  alertaId: z.string().optional(),
  riesgo: z.enum(['BAJO', 'MEDIO', 'ALTO']),
  motivos: z.array(z.string()).default([]),
  similitudBiometrica: z.number().optional(),
});

export const evaluarSolicitudSchema = z.object({
  creditoId: z.string().uuid().optional(),
  solicitudId: z.string().min(1),
  solicitanteId: z.string().min(1),
  nombreSolicitante: z.string().nullable().optional(),
  documentoSolicitante: z.string().nullable().optional(),
  documentoHash: z.string().nullable().optional(),
  fondoId: z.string().min(1).optional(),
  montoUsd: z.number().positive().max(100_000),
  plazoMeses: z.number().int().min(1).max(120),
  canalDesembolso: z.enum(['BILLETERA', 'BANCO', 'CORRESPONSAL']),
  cuentaDestino: z.string().min(3).max(120),
  puntajeScore: z.number().int().min(300).max(850),
  probabilidadIncumplimiento: z.number().min(0).max(1).nullable().optional(),
  resultadoScoring: z.enum(['APROBADO', 'REVISION_MANUAL', 'RECHAZADO']),
  buroEstado: z
    .enum(['OK', 'CACHE_FRESH', 'CACHE_STALE', 'FALLBACK_SIN_BURO'])
    .optional()
    .default('OK'),
  modeloVersion: z.string().nullable().optional(),
  shapValues: z.array(shapContributionSchema).optional().default([]),
  fuentesResumen: z.record(z.unknown()).optional().default({}),
  alertaFraude: alertaFraudeSchema.nullable().optional(),
  bonificacionEducacion: z.number().min(0).max(5).optional(),
  solicitudIniciadaEn: z.string().datetime().optional(),
  correlationId: z.string().optional(),
});

export const aprobarManualSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  fondoId: z.string().min(1).optional(),
  tasaAnualBase: z.number().min(6).max(60).optional(),
  bonificacionTasa: z.number().min(0).max(5).optional(),
  comentario: z.string().max(1000).optional(),
});

export const rechazarManualSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  motivo: z.string().min(3).max(1000),
});

export const listarCreditosQuerySchema = z.object({
  estado: z
    .enum(['PENDIENTE', 'EN_REVISION_MANUAL', 'APROBADO', 'RECHAZADO', 'REESTRUCTURADO'])
    .optional(),
  solicitanteId: z.string().optional(),
  fondoId: z.string().optional(),
  solicitudId: z.string().optional(),
});

export const creditoIdParamsSchema = z.object({
  creditoId: z.string().uuid(),
});

export const reconstruirQuerySchema = z.object({
  fecha: z.string().optional(),
});

export const beneficioEducacionSchema = z.object({
  nivel: z.number().int().min(0).max(10),
  puntos: z.number().int().min(0),
  bonificacionTasa: z.number().min(0).max(5),
  cursosCompletados: z.number().int().min(0),
});

const creditoService = new CreditoService();

export async function evaluarCredito(req: AuthenticatedRequest, res: Response) {
  const body = req.body as z.infer<typeof evaluarSolicitudSchema>;

  const result = await creditoService.evaluarSolicitud({
    ...body,
    solicitudIniciadaEn: body.solicitudIniciadaEn
      ? new Date(body.solicitudIniciadaEn)
      : new Date(),
    actorId: req.user?.userId ?? body.solicitanteId,
    actorRol: req.user?.rol ?? 'SYSTEM',
  });

  res.status(result.idempotentHit ? 200 : 201).json(result);
}

export async function listarCreditos(req: AuthenticatedRequest, res: Response) {
  const query = req.query as z.infer<typeof listarCreditosQuerySchema>;
  const creditos = await creditoService.listarCreditos(query, req.user);
  res.json({ total: creditos.length, creditos });
}

export async function obtenerBandejaRevision(_req: AuthenticatedRequest, res: Response) {
  const bandeja = await creditoService.obtenerBandejaRevision();
  res.json({ total: bandeja.length, creditos: bandeja });
}

export async function obtenerEstadisticas(_req: AuthenticatedRequest, res: Response) {
  const stats = await creditoService.obtenerEstadisticas();
  res.json(stats);
}

export async function obtenerCreditoDetalle(req: AuthenticatedRequest, res: Response) {
  const { creditoId } = req.params;
  const credito = await creditoService.obtenerCreditoPorId(creditoId, req.user);
  res.json({ credito });
}

export async function aprobarCreditoManual(req: AuthenticatedRequest, res: Response) {
  const { creditoId } = req.params;
  const body = req.body as z.infer<typeof aprobarManualSchema>;
  const credito = await creditoService.aprobarManualmente(creditoId, {
    analistaId: req.user!.userId,
    analistaRol: req.user!.rol,
    ...body,
  });
  res.json({ credito });
}

export async function rechazarCreditoManual(req: AuthenticatedRequest, res: Response) {
  const { creditoId } = req.params;
  const body = req.body as z.infer<typeof rechazarManualSchema>;
  const credito = await creditoService.rechazarManualmente(creditoId, {
    analistaId: req.user!.userId,
    analistaRol: req.user!.rol,
    ...body,
  });
  res.json({ credito });
}

export async function obtenerEventosCredito(req: AuthenticatedRequest, res: Response) {
  const { creditoId } = req.params;
  const eventos = await creditoService.obtenerEventos(creditoId, req.user);
  res.json({
    creditoId,
    total: eventos.length,
    eventos,
  });
}

export async function reconstruirEstadoCredito(req: AuthenticatedRequest, res: Response) {
  const { creditoId } = req.params;
  const { fecha } = req.query as z.infer<typeof reconstruirQuerySchema>;
  const resultado = await creditoService.reconstruirEstado(creditoId, fecha, req.user);
  res.json(resultado);
}

export async function obtenerBeneficioEducacion(req: AuthenticatedRequest, res: Response) {
  const { solicitanteId } = req.params;
  const beneficio = await creditoService.obtenerBeneficioEducacion(solicitanteId);
  res.json({ beneficio });
}

export async function registrarBeneficioEducacion(req: AuthenticatedRequest, res: Response) {
  const { solicitanteId } = req.params;
  const body = req.body as z.infer<typeof beneficioEducacionSchema>;
  const beneficio = await creditoService.registrarBeneficioEducacion({
    solicitanteId,
    ...body,
  });
  res.status(200).json({ beneficio });
}
