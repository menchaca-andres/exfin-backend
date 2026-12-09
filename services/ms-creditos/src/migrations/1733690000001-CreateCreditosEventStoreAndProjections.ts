import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCreditosEventStoreAndProjections1733690000001
  implements MigrationInterface
{
  name = 'CreateCreditosEventStoreAndProjections1733690000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // 1. Append-only Event Store with optimistic concurrency unique constraint (credito_id, version)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credito_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "credito_id" uuid NOT NULL,
        "version" integer NOT NULL,
        "event_type" varchar(64) NOT NULL,
        "payload" text NOT NULL,
        "actor_id" varchar(120),
        "actor_rol" varchar(40),
        "correlation_id" varchar(120),
        "external_event_id" varchar(120),
        "occurred_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credito_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_credito_events_credito_version" UNIQUE ("credito_id", "version")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_credito_events_credito_occurred"
      ON "credito_events" ("credito_id", "occurred_at")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_credito_events_external_event_id"
      ON "credito_events" ("external_event_id")
      WHERE "external_event_id" IS NOT NULL
    `);

    // Enforce strict append-only immutability on credito_events at PostgreSQL level
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION prevent_credito_events_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'credito_events is append-only: % operations are forbidden', TG_OP;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_credito_events_append_only ON "credito_events";
      CREATE TRIGGER trg_credito_events_append_only
      BEFORE UPDATE OR DELETE ON "credito_events"
      FOR EACH ROW EXECUTE FUNCTION prevent_credito_events_mutation();
    `);

    // 2. CQRS Read Model / Materialized Projection
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credito_proyecciones" (
        "credito_id" uuid NOT NULL,
        "solicitud_id" varchar(120) NOT NULL,
        "solicitante_id" varchar(120) NOT NULL,
        "nombre_solicitante" text,
        "documento_solicitante" text,
        "documento_hash" varchar(128),
        "fondo_id" varchar(80) NOT NULL DEFAULT 'fondo-andino-01',
        "monto_usd" numeric(12,2) NOT NULL,
        "plazo_meses" integer NOT NULL,
        "tasa_anual_base" numeric(6,2) NOT NULL,
        "bonificacion_tasa" numeric(6,2) NOT NULL DEFAULT 0,
        "tasa_anual_final" numeric(6,2) NOT NULL,
        "canal_desembolso" varchar(24) NOT NULL,
        "cuenta_destino" text NOT NULL,
        "estado" varchar(32) NOT NULL,
        "aprobacion_automatica" boolean NOT NULL DEFAULT false,
        "requiere_revision_manual" boolean NOT NULL DEFAULT false,
        "motivos_escalamiento" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "puntaje_score" integer NOT NULL,
        "probabilidad_incumplimiento" numeric(6,4),
        "resultado_scoring" varchar(32) NOT NULL,
        "buro_estado" varchar(32) NOT NULL DEFAULT 'OK',
        "modelo_version" varchar(64),
        "shap_values" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "fuentes_resumen" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "alerta_fraude" jsonb,
        "acuerdos_cobranza" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "motivo_rechazo" text,
        "revisado_por" varchar(120),
        "comentario_analista" text,
        "tiempo_total_ms" integer,
        "ultima_version" integer NOT NULL DEFAULT 0,
        "solicitud_iniciada_en" timestamptz NOT NULL,
        "decidido_en" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credito_proyecciones_credito_id" PRIMARY KEY ("credito_id"),
        CONSTRAINT "UQ_credito_proyecciones_solicitud" UNIQUE ("solicitud_id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_credito_proyecciones_estado"
      ON "credito_proyecciones" ("estado")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_credito_proyecciones_solicitante"
      ON "credito_proyecciones" ("solicitante_id")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_credito_proyecciones_fondo"
      ON "credito_proyecciones" ("fondo_id")
    `);

    // 3. Education rate bonus read cache (populated by educacion.nivel events)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "beneficios_educacion" (
        "solicitante_id" varchar(120) NOT NULL,
        "nivel" integer NOT NULL DEFAULT 0,
        "puntos" integer NOT NULL DEFAULT 0,
        "bonificacion_tasa" numeric(6,2) NOT NULL DEFAULT 0,
        "cursos_completados" integer NOT NULL DEFAULT 0,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_beneficios_educacion_solicitante" PRIMARY KEY ("solicitante_id")
      )
    `);

    // 4. Snapshots for Event Sourcing acceleration
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credito_snapshots" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "credito_id" uuid NOT NULL,
        "version" integer NOT NULL,
        "estado_snapshot" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credito_snapshots_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_credito_snapshots_credito_version" UNIQUE ("credito_id", "version")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "credito_snapshots"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "beneficios_educacion"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credito_proyecciones"`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_credito_events_append_only ON "credito_events"`,
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS prevent_credito_events_mutation`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credito_events"`);
  }
}
