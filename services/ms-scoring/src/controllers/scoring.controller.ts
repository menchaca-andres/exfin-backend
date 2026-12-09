import type { Request, Response } from 'express';
import { AppError, type AuthenticatedRequest } from '@neolend/shared';
import { scoringRepository } from '../repositories/scoring.repository';
import { bureau, evaluate, fairnessReport, recent } from '../services/scoring.service';

export async function postEvaluation(req: AuthenticatedRequest, res: Response) {
  if (req.user?.rol === 'SOLICITANTE' && req.body.solicitanteId !== req.user.userId) {
    throw new AppError('FORBIDDEN', 'La evaluación corresponde a otro solicitante', 403);
  }
  res.json(await evaluate(req.body));
}

export async function listEvaluations(_req: Request, res: Response) {
  res.json({ evaluaciones: await recent() });
}

export async function getActive(_req: Request, res: Response) {
  const { slot, version, umbral } = await scoringRepository.model();
  res.json({ slot, version, umbral });
}

export async function putActive(req: Request, res: Response) {
  const { slot, version, umbral } = await scoringRepository.activate(req.body.slot);
  res.json({ slot, version, umbral });
}

export async function getBureau(_req: Request, res: Response) {
  res.json(bureau.status());
}

export async function getFairness(req: Request, res: Response) {
  const month = typeof req.query.mes === 'string' ? req.query.mes : new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 7);
  res.json(await fairnessReport(month));
}
