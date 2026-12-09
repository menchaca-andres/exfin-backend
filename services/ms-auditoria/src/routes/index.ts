import { Router } from 'express';
import { z } from 'zod';
import {
  asyncHandler,
  requireRoles,
  validateBody,
  validateQuery,
} from '@neolend/shared';
import { getHealth } from '../controllers/health.controller';
import {
  exportarReporteMensual,
  listarRegistros,
  obtenerClavePublica,
  obtenerRegistro,
  registrarManual,
  verificarCadena,
} from '../controllers/auditoria.controller';

const mesRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

const listarQuerySchema = z.object({
  mes: z.string().regex(mesRegex, 'Format must be YYYY-MM').optional(),
});

const reporteQuerySchema = z.object({
  mes: z.string().regex(mesRegex, 'Format must be YYYY-MM').optional(),
  formato: z.enum(['json', 'csv']).optional(),
});

const registrarManualSchema = z.object({
  eventId: z.string().min(1).optional(),
  eventType: z.string().min(1).optional(),
  solicitudId: z.string().min(1),
  creditoId: z.string().nullable().optional(),
  solicitanteId: z.string().min(1),
  documentoHash: z.string().nullable().optional(),
  modeloVersion: z.string().nullable().optional(),
  modeloSlot: z.enum(['BLUE', 'GREEN']).nullable().optional(),
  variablesEntrada: z.record(z.unknown()).default({}),
  pesosModelo: z.record(z.unknown()).default({}),
  shapValues: z.array(z.unknown()).default([]),
  puntaje: z.number().nullable().optional(),
  probabilidadIncumplimiento: z.number().nullable().optional(),
  decisionFinal: z.string().min(1),
  ocurridoEn: z.string().optional(),
});

export const router = Router();

router.get('/health', asyncHandler(getHealth));

// Public Ed25519 verification key (CA-02)
router.get('/public-key', asyncHandler(obtenerClavePublica));

// Chain & signature tamper verification (CA-03)
router.get(
  '/verificar',
  requireRoles('REGULADOR', 'ANALISTA', 'ADMIN'),
  asyncHandler(verificarCadena),
);

// Query signed records filtered by month (CA-05)
router.get(
  '/registros',
  requireRoles('REGULADOR', 'ANALISTA', 'ADMIN'),
  validateQuery(listarQuerySchema),
  asyncHandler(listarRegistros),
);
router.get(
  '/registros/:id',
  requireRoles('REGULADOR', 'ANALISTA', 'ADMIN'),
  asyncHandler(obtenerRegistro),
);

// Export monthly signed report for Superintendencia (CA-05)
router.get(
  '/reportes/mensual',
  requireRoles('REGULADOR', 'ADMIN'),
  validateQuery(reporteQuerySchema),
  asyncHandler(exportarReporteMensual),
);

// Admin/test ingest endpoint (idempotent by eventId)
router.post(
  '/registros',
  requireRoles('ADMIN', 'ANALISTA'),
  validateBody(registrarManualSchema),
  asyncHandler(registrarManual),
);
