import type { MigrationInterface, QueryRunner } from 'typeorm';
import { blindIndex, encryptAes256Gcm } from '@neolend/shared';

export class InitFraude1733690000001 implements MigrationInterface {
  name = 'InitFraude1733690000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS identidades_robadas (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        ci_hash VARCHAR(64) NOT NULL UNIQUE,
        ci_cifrado TEXT NOT NULL,
        nombre_reportado TEXT NOT NULL,
        vector_biometrico JSONB NOT NULL,
        motivo VARCHAR(255) NOT NULL,
        fuente VARCHAR(100) NOT NULL DEFAULT 'BASE_NACIONAL_LOCAL',
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS intentos_solicitud (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        solicitud_id VARCHAR(100) NOT NULL,
        ci_hash VARCHAR(64) NOT NULL,
        dispositivo_id VARCHAR(120) NOT NULL,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_intentos_ci_hash ON intentos_solicitud (ci_hash);
      CREATE INDEX IF NOT EXISTS idx_intentos_dispositivo ON intentos_solicitud (dispositivo_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS alertas_fraude (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        solicitud_id VARCHAR(100) NOT NULL,
        ci_hash VARCHAR(64) NOT NULL,
        ci_cifrado TEXT NOT NULL,
        dispositivo_id VARCHAR(120) NOT NULL,
        riesgo VARCHAR(16) NOT NULL,
        similitud_biometrica DOUBLE PRECISION NOT NULL DEFAULT 0,
        motivos JSONB NOT NULL DEFAULT '[]'::jsonb,
        estado VARCHAR(24) NOT NULL DEFAULT 'PENDIENTE',
        revisado_por VARCHAR(100),
        comentario_revision TEXT,
        revisado_en TIMESTAMPTZ,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_alertas_solicitud ON alertas_fraude (solicitud_id);
      CREATE INDEX IF NOT EXISTS idx_alertas_ci_hash ON alertas_fraude (ci_hash);
    `);

    // Seed local stolen-identities database (data residency: never leaves the country)
    const seeds = [
      {
        ci: '9011223',
        nombre: 'Identidad Comprometida Test',
        vector: [0.99, 0.01, 0.98, 0.02, 0.97, 0.03, 0.96, 0.04],
        motivo: 'Documento reportado como robado en registro policial local',
        fuente: 'SEGIP_ALERTA_LOCAL',
      },
      {
        ci: '9988776',
        nombre: 'Documento Suplantado 02',
        vector: [0.91, 0.12, 0.88, 0.09, 0.93, 0.14, 0.87, 0.11],
        motivo: 'Suplantacion biometrica detectada en red financiera',
        fuente: 'ASFI_FRAUDE_LOCAL',
      },
      {
        ci: '9455112',
        nombre: 'Documento Falsificado 03',
        vector: [0.05, 0.94, 0.08, 0.91, 0.04, 0.96, 0.07, 0.93],
        motivo: 'Patron facial asociado a red de identidad sintetica',
        fuente: 'NEOLEND_WATCHLIST_LOCAL',
      },
    ];

    for (const seed of seeds) {
      await queryRunner.query(
        `
        INSERT INTO identidades_robadas (ci_hash, ci_cifrado, nombre_reportado, vector_biometrico, motivo, fuente)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6)
        ON CONFLICT (ci_hash) DO NOTHING;
        `,
        [
          blindIndex(seed.ci),
          encryptAes256Gcm(seed.ci),
          encryptAes256Gcm(seed.nombre),
          JSON.stringify(seed.vector),
          seed.motivo,
          seed.fuente,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS alertas_fraude;`);
    await queryRunner.query(`DROP TABLE IF EXISTS intentos_solicitud;`);
    await queryRunner.query(`DROP TABLE IF EXISTS identidades_robadas;`);
  }
}
