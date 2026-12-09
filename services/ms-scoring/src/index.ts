import 'reflect-metadata';
import { validarClavesCifrado } from '@neolend/shared';
import { AppDataSource } from './config/dataSource';
import { createApp } from './app';
import { startConsumers } from './events/consumers/event.consumer';
import { eventBus } from './events/producers/event.producer';
import { startScoring } from './services/scoring.service';

const PORT = Number(process.env.PORT || 3002);

async function bootstrap() {
  try {
    validarClavesCifrado();
  } catch (err) {
    console.error(`[ms-scoring] No arranca: ${(err as Error).message}`);
    process.exit(1);
  }

  await AppDataSource.initialize();
  await AppDataSource.runMigrations();
  console.log('[ms-scoring] Connected to database "scoring"');
  const stopScoring = await startScoring();
  void startConsumers().catch(error => {
    console.warn('[ms-scoring] Kafka consumer startup failed:', error);
  });

  const server = createApp().listen(PORT, () => console.log('[ms-scoring] listening on port ' + PORT));
  const shutdown = async () => {
    await new Promise<void>(resolve => { server.close(() => resolve()); });
    await stopScoring();
    await eventBus.disconnect().catch(() => undefined);
    await AppDataSource.destroy();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

bootstrap().catch(error => {
  console.error('[ms-scoring] startup failed:', error);
  process.exit(1);
});
