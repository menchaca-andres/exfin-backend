import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitAuditoria1733690000001 implements MigrationInterface {
  name = 'InitAuditoria1733690000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS claves_firma (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        fingerprint VARCHAR(64) NOT NULL UNIQUE,
        algoritmo VARCHAR(32) NOT NULL DEFAULT 'Ed25519',
        public_key_pem TEXT NOT NULL,
        private_key_pem_cifrada TEXT NOT NULL,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS registros_auditoria (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        secuencia INT NOT NULL UNIQUE,
        event_id VARCHAR(120) NOT NULL UNIQUE,
        event_type VARCHAR(64) NOT NULL,
        solicitud_id VARCHAR(100) NOT NULL,
        credito_id VARCHAR(100),
        solicitante_id VARCHAR(100) NOT NULL,
        documento_hash VARCHAR(64),
        modelo_version VARCHAR(64),
        modelo_slot VARCHAR(16),
        variables_entrada JSONB NOT NULL DEFAULT '{}'::jsonb,
        pesos_modelo JSONB NOT NULL DEFAULT '{}'::jsonb,
        shap_values JSONB NOT NULL DEFAULT '[]'::jsonb,
        puntaje DOUBLE PRECISION,
        probabilidad_incumplimiento DOUBLE PRECISION,
        decision_final VARCHAR(64) NOT NULL,
        prev_hash VARCHAR(64) NOT NULL,
        record_hash VARCHAR(64) NOT NULL,
        firma_ed25519 TEXT NOT NULL,
        public_key_fingerprint VARCHAR(64) NOT NULL,
        periodo_mes VARCHAR(7) NOT NULL,
        ocurrido_en VARCHAR(40) NOT NULL,
        retencion_hasta TIMESTAMPTZ NOT NULL,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_auditoria_solicitud ON registros_auditoria (solicitud_id);
      CREATE INDEX IF NOT EXISTS idx_auditoria_periodo_mes ON registros_auditoria (periodo_mes);
    `);

    // Explicitly reinforce append-only grants for runtime role svc_auditoria
    await queryRunner.query(`
      GRANT SELECT, INSERT ON TABLE claves_firma TO svc_auditoria;
      GRANT SELECT, INSERT ON TABLE registros_auditoria TO svc_auditoria;
      REVOKE UPDATE, DELETE, TRUNCATE ON TABLE registros_auditoria FROM svc_auditoria;
      REVOKE UPDATE, DELETE, TRUNCATE ON TABLE claves_firma FROM svc_auditoria;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS registros_auditoria;`);
    await queryRunner.query(`DROP TABLE IF EXISTS claves_firma;`);
  }
}
