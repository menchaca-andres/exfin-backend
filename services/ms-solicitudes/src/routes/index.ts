import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireAuth, requireRoles, validateBody } from '@neolend/shared';
import { getHealth } from '../controllers/health.controller';
import { crearSolicitud, listarSolicitudes, obtenerSolicitud } from '../controllers/solicitud.controller';

const crearSolicitudSchema = z.object({
  documentoImagenBase64: z.string().min(10, 'Document image is required'),
  documentoNombreArchivo: z.string().min(1).max(180).default('documento-identidad.png'),
  montoUsd: z.number().min(50).max(50000),
  plazoMeses: z.number().int().min(1).max(60),
  canalDesembolso: z.enum(['BILLETERA', 'BANCO', 'CORRESPONSAL']).default('BILLETERA'),
  cuentaDestino: z.string().min(3).max(80).default('70012345'),
  dispositivoId: z.string().min(2).max(120).default('mobile-app-web'),
  perfilDemo: z.string().max(60).optional(),
});

export const router = Router();

router.get('/health', asyncHandler(getHealth));

router.post('/', requireRoles('SOLICITANTE', 'ANALISTA', 'ADMIN'), validateBody(crearSolicitudSchema), asyncHandler(crearSolicitud));

router.get('/', requireAuth, asyncHandler(listarSolicitudes));
router.get('/:id', requireAuth, asyncHandler(obtenerSolicitud));
