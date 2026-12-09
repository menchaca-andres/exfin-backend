import type { NextFunction, Request, Response } from 'express';
import type { InversionistasService } from '../services/inversionistas.service';

export class InversionistasController {
  constructor(private readonly service: InversionistasService) {}

  obtenerPortal = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryFondo = typeof req.query.fondoId === 'string' ? req.query.fondoId : undefined;
      const fondoId = queryFondo ?? 'FONDO-ANDES-01';
      const data = await this.service.obtenerPortal(fondoId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  stream = (req: Request, res: Response): void => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'ok' })}\n\n`);
    this.service.registerSseClient(res);
  };
}
