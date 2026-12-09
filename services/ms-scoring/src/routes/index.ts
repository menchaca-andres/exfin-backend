import { Router } from 'express';
import { asyncHandler, requireRoles, validateBody, validateQuery } from '@neolend/shared';
import { z } from 'zod';
import { getHealth } from '../controllers/health.controller';
import { getActive, getBureau, getFairness, listEvaluations, postEvaluation, putActive } from '../controllers/scoring.controller';
import { evaluationSchema } from '../services/scoring.service';

export const router = Router();
const analyst = requireRoles('ANALISTA', 'ADMIN');

router.get('/health', asyncHandler(getHealth));
router.post(['/evaluar', '/evaluaciones'], requireRoles('SOLICITANTE', 'ANALISTA', 'ADMIN'), validateBody(evaluationSchema), asyncHandler(postEvaluation));
router.get('/evaluaciones', analyst, asyncHandler(listEvaluations));
router.get('/modelos/activo', analyst, asyncHandler(getActive));
router.put('/modelos/activo', requireRoles('ADMIN'), validateBody(z.object({ slot: z.enum(['BLUE', 'GREEN']) })), asyncHandler(putActive));
router.get('/buro/estado', analyst, asyncHandler(getBureau));
router.get('/auditoria/sesgo', requireRoles('ANALISTA', 'ADMIN', 'REGULADOR'),
  validateQuery(z.object({ mes: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/).optional() })), asyncHandler(getFairness));
