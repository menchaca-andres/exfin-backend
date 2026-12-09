import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSolicitudes1733690000001 implements MigrationInterface {
  name = 'InitSolicitudes1733690000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS solicitudes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        solicitante_id VARCHAR(100) NOT NULL,
        ci_hash VARCHAR(64),
        ci_cifrado TEXT,
        nombre_completo_cifrado TEXT,
        fecha_nacimiento_cifrada TEXT,
        documento_imagen_cifrada TEXT NOT NULL,
        documento_nombre_archivo VARCHAR(180) NOT NULL,
        monto_usd DOUBLE PRECISION NOT NULL,
        plazo_meses INT NOT NULL,
        canal_desembolso VARCHAR(24) NOT NULL DEFAULT 'BILLETERA',
        cuenta_destino_cifrada TEXT NOT NULL,
        dispositivo_id VARCHAR(120) NOT NULL,
        estado VARCHAR(32) NOT NULL DEFAULT 'INICIADA',
        fraude_riesgo VARCHAR(16),
        fraude_alerta_id VARCHAR(100),
        puntaje_score DOUBLE PRECISION,
        credito_id VARCHAR(100),
        decision_resumen JSONB,
        metadata_demografica JSONB,
        procesamiento_local BOOLEAN NOT NULL DEFAULT TRUE,
        tiempo_total_ms INT,
        cumple_sla_3min BOOLEAN,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_solicitudes_solicitante ON solicitudes (solicitante_id);
      CREATE INDEX IF NOT EXISTS idx_solicitudes_ci_hash ON solicitudes (ci_hash);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pasos_solicitud (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        solicitud_id UUID NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE,
        orden INT NOT NULL,
        paso VARCHAR(32) NOT NULL,
        estado VARCHAR(24) NOT NULL,
        duracion_ms INT NOT NULL DEFAULT 0,
        detalle JSONB,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_pasos_solicitud_id ON pasos_solicitud (solicitud_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS pasos_solicitud;`);
    await queryRunner.query(`DROP TABLE IF EXISTS solicitudes;`);
  }
}
