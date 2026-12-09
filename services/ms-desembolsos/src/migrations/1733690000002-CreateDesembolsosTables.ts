import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDesembolsosTables1733690000002 implements MigrationInterface {
  name = 'CreateDesembolsosTables1733690000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "desembolsos" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "credito_id" uuid NOT NULL,
        "solicitud_id" varchar(120) NOT NULL,
        "solicitante_id" varchar(120) NOT NULL,
        "fondo_id" varchar(80) NOT NULL DEFAULT 'fondo-andino-01',
        "referencia_unica" varchar(160) NOT NULL,
        "monto_usd" numeric(12,2) NOT NULL,
        "plazo_meses" integer NOT NULL,
        "tasa_anual_final" numeric(6,2) NOT NULL,
        "canal" varchar(24) NOT NULL,
        "cuenta_destino" text NOT NULL,
        "estado" varchar(32) NOT NULL DEFAULT 'PENDIENTE',
        "intentos" integer NOT NULL DEFAULT 0,
        "max_intentos" integer NOT NULL DEFAULT 3,
        "ultimo_error" text,
        "codigo_retiro" text,
        "codigo_vence_en" timestamptz,
        "proveedor_referencia" varchar(160),
        "canales_alternativos" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "desembolsado_en" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_desembolsos_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_desembolsos_referencia_unica" UNIQUE ("referencia_unica")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_desembolsos_credito_id"
      ON "desembolsos" ("credito_id")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_desembolsos_solicitante_id"
      ON "desembolsos" ("solicitante_id")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_desembolsos_estado"
      ON "desembolsos" ("estado")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "desembolso_intentos" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "desembolso_id" uuid NOT NULL,
        "numero_intento" integer NOT NULL,
        "canal" varchar(24) NOT NULL,
        "cuenta_destino_enmascarada" varchar(64) NOT NULL,
        "exitoso" boolean NOT NULL,
        "backoff_ms" integer NOT NULL DEFAULT 0,
        "codigo_respuesta" varchar(64),
        "mensaje_error" text,
        "proveedor_referencia" varchar(160),
        "ejecutado_en" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_desembolso_intentos_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_desembolso_intentos_desembolso"
          FOREIGN KEY ("desembolso_id") REFERENCES "desembolsos"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_desembolso_intentos_desembolso"
      ON "desembolso_intentos" ("desembolso_id", "numero_intento")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "desembolso_intentos"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "desembolsos"`);
  }
}
