import 'reflect-metadata';
import path from 'node:path';
import { DataSource } from 'typeorm';

try {
  process.loadEnvFile?.(path.resolve(__dirname, '../../../../.env'));
} catch {
  // .env is optional (Docker injects environment variables directly)
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost',
  port: Number(process.env.DB_PORT || process.env.POSTGRES_PORT || 5432),
  username: process.env.DB_USER || 'svc_solicitudes',
  password: process.env.DB_PASS || 'solicitudes_pass',
  database: process.env.DB_NAME || 'solicitudes',
  entities: [path.join(__dirname, '../entities/*.{ts,js}')],
  migrations: [path.join(__dirname, '../migrations/*.{ts,js}')],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
});
