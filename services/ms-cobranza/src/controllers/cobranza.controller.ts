import type { NextFunction, Request, Response } from 'express';
import type { CobranzaService } from '../services/cobranza.service';

export class CobranzaController {
  constructor(private readonly service: CobranzaService) {}

  resumen = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const creditoId = typeof req.query.creditoId === 'string' ? req.query.creditoId : undefined;
      const data = await this.service.listarResumen(creditoId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  adelantarReloj = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dias = Number(req.body?.dias ?? 15);
      const data = await this.service.adelantarReloj(dias);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  registrarPago = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.registrarPago(req.params.id);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  crearAcuerdo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const gestorId = (req.headers['x-user-id'] as string) || 'gestor-cobranza-01';
      const data = await this.service.crearAcuerdo({
        creditoId: req.body.creditoId,
        tipo: req.body.tipo,
        gestorId,
        nuevoPlazoMeses: Number(req.body.nuevoPlazoMeses),
        nuevaTasaAnual: Number(req.body.nuevaTasaAnual),
        detalle: req.body.detalle,
      });
      res.status(201).json(data);
    } catch (err) {
      next(err);
    }
  };
}
