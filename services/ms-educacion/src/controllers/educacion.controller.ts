import type { NextFunction, Request, Response } from 'express';
import type { EducacionService } from '../services/educacion.service';

export class EducacionController {
  constructor(private readonly service: EducacionService) {}

  private resolveSolicitanteId(req: Request): string {
    return (
      (typeof req.query.solicitanteId === 'string' && req.query.solicitanteId) ||
      req.body?.solicitanteId ||
      (req.headers['x-user-id'] as string) ||
      'usr-solicitante-01'
    );
  }

  obtenerEstado = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const solicitanteId = this.resolveSolicitanteId(req);
      const data = await this.service.obtenerEstadoUsuario(solicitanteId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  evaluarQuiz = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const solicitanteId = this.resolveSolicitanteId(req);
      const data = await this.service.evaluarCuestionario(
        solicitanteId,
        req.params.id,
        req.body.respuestas,
      );
      res.json(data);
    } catch (err) {
      next(err);
    }
  };
}
