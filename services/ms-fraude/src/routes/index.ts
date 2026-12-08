import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireRoles, validateBody, validateQuery } from '@neolend/shared';
import { getHealth } from '../controllers/health.controller';
import { evaluarFraude, listarAlertas, listarIdentidadesRobadas, obtenerAlerta, registrarIdentidadRobada, resolverAlerta } from '../controllers/fraude.controller';

const evaluarSchema = z.object({
  solicitudId: z.string().min(1),
  ci: z.string().min(4).max(32),
  vectorBiometrico: z.array(z.number()).min(4).max(128),
  dispositivoId: z.string().min(2).max(120).default('mobile-app-default'),
});

const listarAlertasQuerySchema = z.object({
  estado: z.enum(['PENDIENTE', 'CONFIRMADA', 'DESCARTADA']).optional(),
  riesgo: z.enum(['BAJO', 'MEDIO', 'ALTO']).optional(),
});

const resolverAlertaSchema = z.object({
  estado: z.enum(['CONFIRMADA', 'DESCARTADA']),
  comentario: z.string().max(500).optional(),
});

const nuevaIdentidadSchema = z.object({
  ci: z.string().min(4).max(32),
  nombreReportado: z.string().min(2).max(120),
  vectorBiometrico: z.array(z.number()).min(4).max(128),
  motivo: z.string().min(4).max(255),
  fuente: z.string().max(100).optional(),
});

export const router = Router();

router.get('/health', asyncHandler(getHealth));

router.post('/evaluar', validateBody(evaluarSchema), asyncHandler(evaluarFraude));

router.get(
  '/alertas',
  requireRoles('ANALISTA', 'ADMIN', 'REGULADOR'),
  validateQuery(listarAlertasQuerySchema),
  asyncHandler(listarAlertas),
);
router.get(
  '/alertas/:id',
  requireRoles('ANALISTA', 'ADMIN', 'REGULADOR'),
  asyncHandler(obtenerAlerta),
);
router.patch(
  '/alertas/:id/resolver',
  requireRoles('ANALISTA', 'ADMIN'),
  validateBody(resolverAlertaSchema),
  asyncHandler(resolverAlerta),
);

router.get(
  '/identidades-robadas',
  requireRoles('ANALISTA', 'ADMIN', 'REGULADOR'),
  asyncHandler(listarIdentidadesRobadas),
);
router.post(
  '/identidades-robadas',
  requireRoles('ANALISTA', 'ADMIN'),
  validateBody(nuevaIdentidadSchema),
  asyncHandler(registrarIdentidadRobada),
);
