import 'reflect-metadata';
import path from 'node:path';
import { DataSource } from 'typeorm';

try {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
} catch {
  // .env is optional (Docker injects environment variables directly)
}

const baseConfig = {
  type: 'postgres' as const,
  host: process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost',
  port: Number(process.env.DB_PORT || process.env.POSTGRES_PORT || 5432),
  database: process.env.DB_NAME || 'auditoria',
  entities: [path.join(__dirname, '../entities/*.{ts,js}')],
  migrations: [path.join(__dirname, '../migrations/*.{ts,js}')],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
};

/**
 * Runtime DataSource uses svc_auditoria, which only has SELECT + INSERT privileges in PostgreSQL.
 */
export const AppDataSource = new DataSource({
  ...baseConfig,
  username: process.env.DB_USER || 'svc_auditoria',
  password: process.env.DB_PASS || 'auditoria_pass',
});

/**
 * Migration DataSource uses auditoria_migrator to create append-only tables before runtime starts.
 */
export const MigratorDataSource = new DataSource({
  ...baseConfig,
  username: process.env.DB_MIGRATOR_USER || 'auditoria_migrator',
  password: process.env.DB_MIGRATOR_PASS || 'auditoria_migrator_pass',
});
