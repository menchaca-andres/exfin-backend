import type { Response } from 'express';
import { AppError, type AuthenticatedRequest } from '@neolend/shared';
import { SolicitudService } from '../services/solicitud.service';

const solicitudService = new SolicitudService();

export async function crearSolicitud(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('UNAUTHORIZED', 'Authenticated user required', 401);
  }
  const result = await solicitudService.crearYOrquestar(req.body, req.user);
  res.status(201).json(result);
}

export async function listarSolicitudes(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('UNAUTHORIZED', 'Authenticated user required', 401);
  }
  const solicitudes = await solicitudService.listar(req.user);
  res.json({ total: solicitudes.length, solicitudes });
}

export async function obtenerSolicitud(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('UNAUTHORIZED', 'Authenticated user required', 401);
  }
  const solicitud = await solicitudService.obtenerPorId(req.params.id, req.user);
  res.json(solicitud);
}
