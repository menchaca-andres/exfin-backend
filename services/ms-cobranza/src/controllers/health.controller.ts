import type { Request, Response } from 'express';
import { HealthService } from '../services/health.service';

const healthService = new HealthService();

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const status = await healthService.getStatus();
  res.json(status);
}
