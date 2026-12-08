import express from 'express';
import cors from 'cors';
import { errorHandler, notFoundHandler } from '@neolend/shared';
import { DEMO_PROFILES } from './config/demoProfiles';

const PORT = Number(process.env.PORT || 3010);
const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: ['text/xml', 'application/xml', 'application/soap+xml'] }));

app.get('/health', (_req, res) => {
  res.json({
    service: 'simuladores',
    status: 'ok',
    owner: 'I1',
    hu: 'HU-02',
    endpoints: [
      'GET  /profiles',
      'POST /buro/soap              (TODO HU-02: SOAP XML, 10 RPS, 30% 8-15s latency)',
      'GET  /fuentes/:ci            (TODO HU-02: servicios publicos, billeteras, ecommerce, recargas)',
      'POST /ocr                    (TODO HU-02: documento -> datos + vector biometrico)',
      'POST /mensajeria/enviar      (TODO HU-02: WhatsApp/SMS/email inbox)',
      'GET  /mensajeria/bandeja     (TODO HU-02)',
      'POST /desembolso/:canal      (TODO HU-02: billetera|banco|corresponsal; cuenta *999 falla)',
    ],
  });
});

app.get('/profiles', (_req, res) => {
  res.json({ profiles: DEMO_PROFILES });
});

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[simuladores] listening on port ${PORT}`);
});
