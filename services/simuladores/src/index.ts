import express from 'express';
import cors from 'cors';
import { errorHandler, extractUserContext, notFoundHandler } from '@neolend/shared';
import { buroRouter } from './buro/buro.routes';
import { fuentesRouter } from './fuentes/fuentes.routes';
import { ocrRouter } from './ocr/ocr.routes';
import { mensajeriaRouter } from './mensajeria/mensajeria.routes';
import { desembolsoRouter } from './desembolso/desembolso.routes';
import { catalogoRouter } from './catalogo.routes';

/**
 * HU-02 · Simuladores de las APIs externas. Sin base de datos: todo en memoria.
 * Corre dentro del compose, en la red local: la imagen del documento y la biometría no salen del país.
 */
const PORT = Number(process.env.PORT || 3010);
const app = express();

app.use(cors());
app.use(extractUserContext);
// /buro/soap lee el XML crudo con su propio parser; el resto es JSON.
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({
    service: 'simuladores',
    status: 'ok',
    owner: 'I1',
    hu: 'HU-02',
    endpoints: [
      'POST /buro/soap                      SOAP ConsultarHistorial (GET /buro/soap?wsdl)',
      'POST /buro/reporte-mora              acuse del reporte de mora',
      'GET  /buro/reportes-mora',
      'GET|POST /simuladores/buro/modo      NORMAL | LENTO | CAIDO (POST solo ADMIN)',
      'GET  /fuentes/servicios-publicos/:documento',
      'GET  /fuentes/billeteras/:documento',
      'GET  /fuentes/ecommerce/:documento',
      'POST /ocr/documento                  multipart: imagen + perfilDemo',
      'GET  /simuladores/identidades-robadas',
      'POST /mensajeria/enviar',
      'GET  /mensajeria/bandeja',
      'POST /desembolso/:canal/transferir   BILLETERA | BANCO | CORRESPONSAL',
      'GET  /desembolso/transferencias',
      'GET  /simuladores/perfiles',
    ],
  });
});

app.use(buroRouter);
app.use(fuentesRouter);
app.use(ocrRouter);
app.use(mensajeriaRouter);
app.use(desembolsoRouter);
app.use(catalogoRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[simuladores] listening on port ${PORT}`);
});
