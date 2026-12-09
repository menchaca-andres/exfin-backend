import 'reflect-metadata';
import { validarClavesCifrado } from '@neolend/shared';
import { AppDataSource } from './config/dataSource';
import { createApp } from './app';
import { startConsumers } from './events/consumers/event.consumer';
import { eventBus } from './events/producers/event.producer';

const PORT = Number(process.env.PORT || 3003);

async function bootstrap() {
  try {
    validarClavesCifrado();
  } catch (err) {
    console.error(`[ms-creditos] No arranca: ${(err as Error).message}`);
    process.exit(1);
  }

  try {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();
    console.log('[ms-creditos] Connected to database "creditos"');
  } catch (err) {
    console.error('[ms-creditos] Database initialization warning:', err);
  }

  try {
    await startConsumers();
  } catch (err) {
    console.warn('[ms-creditos] Kafka consumer startup skipped (broker unavailable?):', err);
  }

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log('[ms-creditos] listening on port ' + PORT);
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
