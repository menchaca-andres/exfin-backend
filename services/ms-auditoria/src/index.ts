import 'reflect-metadata';
import { validarClavesCifrado } from '@neolend/shared';
import { AppDataSource, MigratorDataSource } from './config/dataSource';
import { createApp } from './app';
import { startConsumers } from './events/consumers/event.consumer';
import { eventBus } from './events/producers/event.producer';

const PORT = Number(process.env.PORT || 3009);

async function bootstrap() {
  try {
    validarClavesCifrado();
  } catch (err) {
    console.error(`[ms-auditoria] No arranca: ${(err as Error).message}`);
    process.exit(1);
  }

  try {
    await MigratorDataSource.initialize();
    await MigratorDataSource.runMigrations();
    await MigratorDataSource.destroy();

    await AppDataSource.initialize();
    console.log('[ms-auditoria] Connected to database "auditoria" as append-only role');
  } catch (err) {
    console.error('[ms-auditoria] Database initialization warning:', err);
  }

  try {
    await startConsumers();
  } catch (err) {
    console.warn('[ms-auditoria] Kafka consumer startup skipped (broker unavailable?):', err);
  }

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log('[ms-auditoria] listening on port ' + PORT);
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
