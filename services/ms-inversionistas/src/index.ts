import 'reflect-metadata';
import { validarClavesCifrado } from '@neolend/shared';
import { AppDataSource } from './config/dataSource';
import { createApp } from './app';
import { startConsumers } from './events/consumers/event.consumer';
import { eventBus } from './events/producers/event.producer';

const PORT = Number(process.env.PORT || 3006);

async function bootstrap() {
  try {
    validarClavesCifrado();
  } catch (err) {
    console.error(`[ms-inversionistas] No arranca: ${(err as Error).message}`);
    process.exit(1);
  }

  try {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();
    console.log('[ms-inversionistas] Connected to database "inversionistas"');
  } catch (err) {
    console.error('[ms-inversionistas] Database initialization warning:', err);
  }

  try {
    await startConsumers();
  } catch (err) {
    console.warn('[ms-inversionistas] Kafka consumer startup skipped (broker unavailable?):', err);
  }

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log('[ms-inversionistas] listening on port ' + PORT);
  });

  const shutdown = async () => {
    server.close();
    await eventBus.disconnect().catch(() => undefined);
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
