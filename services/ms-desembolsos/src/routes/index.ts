import { Router } from 'express';
import {
  asyncHandler,
  requireAuth,
  requireRoles,
  validateBody,
  validateParams,
  validateQuery,
} from '@neolend/shared';
import { getHealth } from '../controllers/health.controller';
import {
  cambiarCanalDesembolso,
  cambiarCanalSchema,
  creditoIdParamsSchema,
  ejecutarDesembolsoManual,
  ejecutarDesembolsoSchema,
  idParamsSchema,
  listarDesembolsos,
  listarDesembolsosQuerySchema,
  obtenerDesembolsoPorCredito,
  obtenerDesembolsoPorId,
  reintentarDesembolso,
} from '../controllers/desembolso.controller';

export const router = Router();

router.get('/health', asyncHandler(getHealth));

router.get(
  '/',
  requireAuth,
  validateQuery(listarDesembolsosQuerySchema),
  asyncHandler(listarDesembolsos),
);

router.post(
  '/ejecutar',
  requireRoles('ANALISTA', 'ADMIN', 'SOLICITANTE'),
  validateBody(ejecutarDesembolsoSchema),
  asyncHandler(ejecutarDesembolsoManual),
);

router.get(
  '/credito/:creditoId',
  requireAuth,
  validateParams(creditoIdParamsSchema),
  asyncHandler(obtenerDesembolsoPorCredito),
);

router.get(
  '/:id',
  requireAuth,
  validateParams(idParamsSchema),
  asyncHandler(obtenerDesembolsoPorId),
);

router.post(
  '/:id/cambiar-canal',
  requireRoles('SOLICITANTE', 'ANALISTA', 'ADMIN'),
  validateParams(idParamsSchema),
  validateBody(cambiarCanalSchema),
  asyncHandler(cambiarCanalDesembolso),
);

router.post(
  '/:id/reintentar',
  requireRoles('SOLICITANTE', 'ANALISTA', 'ADMIN'),
  validateParams(idParamsSchema),
  asyncHandler(reintentarDesembolso),
);
