import express from 'express';
import cors from 'cors';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { errorHandler, notFoundHandler } from '@neolend/shared';
import { authRouter } from './routes/auth.routes';
import { authenticateGateway } from './middleware/auth.middleware';

const PORT = Number(process.env.PORT || 3000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

const SERVICE_TARGETS: Array<{
  prefix: string;
  target: string;
  publicPaths?: string[];
}> = [
  { prefix: '/api/simuladores', target: process.env.SIMULADORES_URL || 'http://localhost:3010' },
  { prefix: '/api/solicitudes', target: process.env.SOLICITUDES_URL || 'http://localhost:3001' },
  { prefix: '/api/scoring', target: process.env.SCORING_URL || 'http://localhost:3002' },
  { prefix: '/api/creditos', target: process.env.CREDITOS_URL || 'http://localhost:3003' },
  { prefix: '/api/desembolsos', target: process.env.DESEMBOLSOS_URL || 'http://localhost:3004' },
  { prefix: '/api/cobranza', target: process.env.COBRANZA_URL || 'http://localhost:3005' },
  { prefix: '/api/inversionistas', target: process.env.INVERSIONISTAS_URL || 'http://localhost:3006' },
  { prefix: '/api/fraude', target: process.env.FRAUDE_URL || 'http://localhost:3007' },
  { prefix: '/api/educacion', target: process.env.EDUCACION_URL || 'http://localhost:3008' },
  {
    prefix: '/api/auditoria',
    target: process.env.AUDITORIA_URL || 'http://localhost:3009',
    publicPaths: ['/public-key'],
  },
];

const app = express();

app.use(
  cors({
    origin: CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({
    service: 'gateway',
    status: 'ok',
    timestamp: new Date().toISOString(),
    routes: SERVICE_TARGETS.map((s) => ({ prefix: s.prefix, target: s.target })),
  });
});

// JSON parsing only for gateway-owned auth routes so proxied bodies stream untouched
app.use('/api/auth', express.json(), authRouter);

for (const svc of SERVICE_TARGETS) {
  app.use(
    svc.prefix,
    (req, res, next) => {
      // Las rutas /internal/* son solo para llamadas entre servicios: nunca se exponen afuera.
      let ruta = req.path;
      try {
        ruta = decodeURIComponent(ruta);
      } catch {
        // ruta mal codificada: se evalúa tal cual
      }
      ruta = ruta.toLowerCase().replace(/\/+/g, '/');
      if (ruta === '/internal' || ruta.startsWith('/internal/')) {
        res.status(404).json({
          code: 'NOT_FOUND',
          message: `Route ${req.method} ${req.originalUrl} not found`,
          details: null,
        });
        return;
      }
      if (req.path === '/health' || svc.publicPaths?.includes(req.path)) {
        next();
        return;
      }
      authenticateGateway(req, res, next);
    },
    createProxyMiddleware({
      target: svc.target,
      changeOrigin: true,
      pathRewrite: (path) => path.replace(new RegExp(`^${svc.prefix}`), '') || '/',
      on: {
        error: (_err, _req, res) => {
          if ('status' in res && typeof res.status === 'function') {
            res.status(502).json({
              code: 'BAD_GATEWAY',
              message: `Downstream service at ${svc.prefix} is unavailable`,
              details: { target: svc.target },
            });
          }
        },
      },
    }),
  );
}

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[gateway] listening on port ${PORT}`);
});
