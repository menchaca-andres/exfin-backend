import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { validateBody } from '@neolend/shared';

/** Mensajería simulada (WhatsApp, SMS y correo). Guarda los últimos 100 en memoria para la bandeja. */
export const mensajeriaRouter = Router();

const CANALES = ['WHATSAPP', 'SMS', 'EMAIL'] as const;
const MAXIMO_BANDEJA = 100;

interface Mensaje {
  mensajeId: string;
  canal: (typeof CANALES)[number];
  destino: string;
  texto: string;
  origen: string | null;
  estado: 'ENTREGADO';
  enviadoEn: string;
}

let bandeja: Mensaje[] = [];

const enviarSchema = z.object({
  canal: z.enum(CANALES),
  destino: z.string().trim().min(3).max(120),
  texto: z.string().trim().min(1).max(2000),
  /** Opcional: qué servicio lo manda, para la bandeja (p. ej. "ms-cobranza"). */
  origen: z.string().trim().max(60).optional(),
});

mensajeriaRouter.post('/mensajeria/enviar', validateBody(enviarSchema), (req: Request, res: Response) => {
  const datos = req.body as z.infer<typeof enviarSchema>;
  const mensaje: Mensaje = {
    mensajeId: crypto.randomUUID(),
    canal: datos.canal,
    destino: datos.destino,
    texto: datos.texto,
    origen: datos.origen ?? null,
    estado: 'ENTREGADO',
    enviadoEn: new Date().toISOString(),
  };
  bandeja = [mensaje, ...bandeja].slice(0, MAXIMO_BANDEJA);
  res.status(201).json({ mensajeId: mensaje.mensajeId, estado: mensaje.estado, enviadoEn: mensaje.enviadoEn });
});

mensajeriaRouter.get('/mensajeria/bandeja', (req: Request, res: Response) => {
  const canal = typeof req.query.canal === 'string' ? req.query.canal.toUpperCase() : undefined;
  const mensajes = canal ? bandeja.filter((m) => m.canal === canal) : bandeja;
  res.json({ total: mensajes.length, mensajes });
});
