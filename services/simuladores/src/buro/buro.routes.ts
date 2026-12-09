import express, { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireRoles, validateBody } from '@neolend/shared';
import { esperar } from '../util/determinista';
import { buro, leerConsultaHistorial, wsdl, xmlFault, xmlRespuestaHistorial } from './buro.service';

const XML = 'text/xml; charset=utf-8';

export const buroRouter = Router();

// ---------- SOAP ----------

buroRouter.get('/buro/soap', (req: Request, res: Response) => {
  // GET /buro/soap?wsdl devuelve el contrato del servicio
  const url = `${req.protocol}://${req.get('host')}/buro/soap`;
  res.type(XML).send(wsdl(url));
});

buroRouter.post(
  '/buro/soap',
  express.text({ type: () => true, limit: '256kb' }),
  async (req: Request, res: Response) => {
    const entrada = buro.evaluarEntrada();

    if (entrada.tipo === 'CAIDO') {
      res
        .status(503)
        .type(XML)
        .send(xmlFault('soapenv:Server', 'Servicio del buró no disponible', 'BURO_NO_DISPONIBLE'));
      return;
    }
    if (entrada.tipo === 'LIMITE') {
      res
        .status(429)
        .set('Retry-After', '1')
        .type(XML)
        .send(
          xmlFault('soapenv:Client', 'Límite de 10 consultas por segundo excedido', 'LIMITE_EXCEDIDO', {
            limitePorSegundo: 10,
            reintentarEnMs: 1000,
          }),
        );
      return;
    }

    const xml = typeof req.body === 'string' ? req.body : '';
    const documento = leerConsultaHistorial(xml);
    if (!documento) {
      buro.marcarInvalida();
      res
        .status(400)
        .type(XML)
        .send(
          xmlFault(
            'soapenv:Client',
            'Se esperaba un sobre SOAP con ConsultarHistorial y un documento válido',
            'SOLICITUD_INVALIDA',
          ),
        );
      return;
    }

    await esperar(entrada.demoraMs);
    if (res.writableEnded || req.socket.destroyed) return; // el cliente cortó por timeout
    buro.marcarRespondida();
    res.status(200).type(XML).send(xmlRespuestaHistorial(buro.consultar(documento)));
  },
);

// ---------- Reporte de morosidad (HU-08) ----------

const reporteMoraSchema = z
  .object({
    creditoId: z.string().min(1),
    diasMora: z.number().int().nonnegative(),
    montoVencido: z.number().nonnegative(),
  })
  .passthrough();

buroRouter.post('/buro/reporte-mora', validateBody(reporteMoraSchema), (req: Request, res: Response) => {
  const acuse = buro.registrarReporteMora(req.body as Record<string, unknown>);
  res.status(201).json({ acuseId: acuse.acuseId, estado: 'RECIBIDO', recibidoEn: acuse.recibidoEn });
});

buroRouter.get('/buro/reportes-mora', (_req: Request, res: Response) => {
  res.json({ reportes: buro.reportesMora() });
});

// ---------- Modo del buró: el control remoto de la demo ----------

const modoSchema = z.object({ modo: z.enum(['NORMAL', 'LENTO', 'CAIDO']) });

for (const ruta of ['/buro/modo', '/simuladores/buro/modo']) {
  buroRouter.get(ruta, (_req: Request, res: Response) => {
    res.json(buro.estado());
  });
  buroRouter.post(ruta, requireRoles('ADMIN'), validateBody(modoSchema), (req: Request, res: Response) => {
    const { modo } = req.body as z.infer<typeof modoSchema>;
    console.log(`[simuladores] buró en modo ${modo}`);
    res.json(buro.cambiarModo(modo));
  });
}

buroRouter.post('/buro/estadisticas/reiniciar', requireRoles('ADMIN'), (_req: Request, res: Response) => {
  buro.reiniciarEstadisticas();
  res.json(buro.estado());
});
