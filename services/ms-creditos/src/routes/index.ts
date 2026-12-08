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
  aprobarCreditoManual,
  aprobarManualSchema,
  beneficioEducacionSchema,
  creditoIdParamsSchema,
  evaluarCredito,
  evaluarSolicitudSchema,
  listarCreditos,
  listarCreditosQuerySchema,
  obtenerBandejaRevision,
  obtenerBeneficioEducacion,
  obtenerCreditoDetalle,
  obtenerEstadisticas,
  obtenerEventosCredito,
  rechazarCreditoManual,
  rechazarManualSchema,
  reconstruirEstadoCredito,
  reconstruirQuerySchema,
  registrarBeneficioEducacion,
} from '../controllers/credito.controller';

export const router = Router();

router.get('/health', asyncHandler(getHealth));

// Command: evaluate credit decision (invoked by ms-solicitudes or authenticated users)
router.post('/evaluar', validateBody(evaluarSolicitudSchema), asyncHandler(evaluarCredito));
router.post('/', validateBody(evaluarSolicitudSchema), asyncHandler(evaluarCredito));

// Queries (CQRS read model)
router.get(
  '/',
  requireAuth,
  validateQuery(listarCreditosQuerySchema),
  asyncHandler(listarCreditos),
);

router.get(
  '/bandeja',
  requireRoles('ANALISTA', 'ADMIN'),
  asyncHandler(obtenerBandejaRevision),
);

router.get(
  '/stats',
  requireRoles('ANALISTA', 'ADMIN', 'REGULADOR', 'INVERSIONISTA', 'GESTOR_COBRANZA'),
  asyncHandler(obtenerEstadisticas),
);

// Education rate bonus cache endpoints
router.get(
  '/beneficios/:solicitanteId',
  requireAuth,
  asyncHandler(obtenerBeneficioEducacion),
);

router.post(
  '/beneficios/:solicitanteId',
  requireRoles('ANALISTA', 'ADMIN', 'SOLICITANTE'),
  validateBody(beneficioEducacionSchema),
  asyncHandler(registrarBeneficioEducacion),
);

// Single credit projection, commands, event stream, and time-travel reconstruction
router.get(
  '/:creditoId',
  requireAuth,
  validateParams(creditoIdParamsSchema),
  asyncHandler(obtenerCreditoDetalle),
);

router.post(
  '/:creditoId/aprobar',
  requireRoles('ANALISTA', 'ADMIN'),
  validateParams(creditoIdParamsSchema),
  validateBody(aprobarManualSchema),
  asyncHandler(aprobarCreditoManual),
);

router.post(
  '/:creditoId/rechazar',
  requireRoles('ANALISTA', 'ADMIN'),
  validateParams(creditoIdParamsSchema),
  validateBody(rechazarManualSchema),
  asyncHandler(rechazarCreditoManual),
);

router.get(
  '/:creditoId/eventos',
  requireAuth,
  validateParams(creditoIdParamsSchema),
  asyncHandler(obtenerEventosCredito),
);

router.get(
  '/:creditoId/reconstruir',
  requireAuth,
  validateParams(creditoIdParamsSchema),
  validateQuery(reconstruirQuerySchema),
  asyncHandler(reconstruirEstadoCredito),
);
