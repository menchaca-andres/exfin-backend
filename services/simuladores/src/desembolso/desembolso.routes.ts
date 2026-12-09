import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError, validateBody, type CanalDesembolso } from '@neolend/shared';
import { enmascarar, esperar, redondear } from '../util/determinista';

/**
 * Canales de desembolso simulados: billetera, banco y corresponsal.
 * - Idempotente por `referencia`: la misma referencia devuelve la misma transferencia, sin pagar dos veces.
 *   Solo se guardan las exitosas: una referencia que falló se puede reintentar, también por otro canal.
 * - Un destino que termina en 999 siempre falla (HTTP 422, code TRANSFERENCIA_RECHAZADA).
 * - Corresponsal: devuelve un codigoRetiro de 8 dígitos que vence en 48 horas.
 */
export const desembolsoRouter = Router();

const CANALES: CanalDesembolso[] = ['BILLETERA', 'BANCO', 'CORRESPONSAL'];
const VIGENCIA_CODIGO_MS = 48 * 60 * 60 * 1000;

interface Transferencia {
  transferenciaId: string;
  referencia: string;
  canal: CanalDesembolso;
  estado: 'COMPLETADA';
  monto: number;
  destino: string;
  completadaEn: string;
  codigoRetiro?: string;
  codigoVenceEn?: string;
}

const porReferencia = new Map<string, { firma: string; transferencia: Transferencia }>();
const historial: Transferencia[] = [];

const transferirSchema = z.object({
  referencia: z.string().trim().min(1).max(100),
  destino: z.string().trim().min(3).max(60),
  monto: z.number().positive().max(100_000),
});

function leerCanal(req: Request, res: Response, next: NextFunction) {
  const canal = String(req.params.canal).toUpperCase() as CanalDesembolso;
  if (!CANALES.includes(canal)) {
    next(new AppError('VALIDATION_ERROR', 'Canal inválido', 400, { canal: req.params.canal, permitidos: CANALES }));
    return;
  }
  res.locals.canal = canal;
  next();
}

desembolsoRouter.post(
  '/desembolso/:canal/transferir',
  leerCanal,
  validateBody(transferirSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    const canal = res.locals.canal as CanalDesembolso;
    const { referencia, destino, monto } = req.body as z.infer<typeof transferirSchema>;
    const firma = `${canal}|${destino}|${redondear(monto)}`;

    const previa = porReferencia.get(referencia);
    if (previa) {
      if (previa.firma !== firma) {
        next(
          new AppError('REFERENCIA_REUTILIZADA', 'La referencia ya se usó con otros datos', 409, {
            referencia,
            transferenciaId: previa.transferencia.transferenciaId,
          }),
        );
        return;
      }
      res.json({ ...previa.transferencia, repetida: true });
      return;
    }

    await esperar(200 + Math.floor(Math.random() * 600));

    if (destino.endsWith('999')) {
      next(
        new AppError('TRANSFERENCIA_RECHAZADA', `El canal ${canal} rechazó la transferencia`, 422, {
          referencia,
          canal,
          motivo: 'CUENTA_DESTINO_INVALIDA',
        }),
      );
      return;
    }

    const transferencia: Transferencia = {
      transferenciaId: crypto.randomUUID(),
      referencia,
      canal,
      estado: 'COMPLETADA',
      monto: redondear(monto),
      destino: enmascarar(destino),
      completadaEn: new Date().toISOString(),
    };
    if (canal === 'CORRESPONSAL') {
      transferencia.codigoRetiro = String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
      transferencia.codigoVenceEn = new Date(Date.now() + VIGENCIA_CODIGO_MS).toISOString();
    }

    // Una segunda llamada con la misma referencia pudo terminar mientras esperábamos.
    const carrera = porReferencia.get(referencia);
    if (carrera) {
      res.json({ ...carrera.transferencia, repetida: true });
      return;
    }
    porReferencia.set(referencia, { firma, transferencia });
    historial.unshift(transferencia);
    historial.splice(100);
    res.status(201).json({ ...transferencia, repetida: false });
  },
);

desembolsoRouter.get('/desembolso/transferencias', (_req: Request, res: Response) => {
  res.json({ transferencias: historial });
});
