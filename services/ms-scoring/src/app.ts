import express from 'express';
import cors from 'cors';
import { errorHandler, extractUserContext, notFoundHandler } from '@neolend/shared';
import { router } from './routes';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(extractUserContext);

  app.use('/', router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
