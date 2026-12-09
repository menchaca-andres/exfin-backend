import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitCobranza1733680001000 implements MigrationInterface {
  name = 'InitCobranza1733680001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cuotas_cobranza" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "credito_id" varchar(100) NOT NULL,
        "solicitante_id" varchar(100) NOT NULL,
        "contacto_cliente" text NOT NULL,
        "canal_preferido" varchar(20) NOT NULL DEFAULT 'WHATSAPP',
        "numero_cuota" int NOT NULL,
        "total_cuotas" int NOT NULL,
        "monto_cuota_usd" numeric(12,2) NOT NULL,
        "saldo_credito_usd" numeric(12,2) NOT NULL,
        "fecha_vencimiento" timestamptz NOT NULL,
        "estado" varchar(25) NOT NULL DEFAULT 'PENDIENTE',
        "dias_mora" int NOT NULL DEFAULT 0,
        "reportado_buro" boolean NOT NULL DEFAULT false,
        "pagada_en" timestamptz NULL,
        "creado_en" timestamptz NOT NULL DEFAULT now(),
        "actualizado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "recordatorios_cobranza" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "credito_id" varchar(100) NOT NULL,
        "cuota_id" varchar(100) NOT NULL,
        "tipo" varchar(30) NOT NULL,
        "canal" varchar(20) NOT NULL,
        "mensaje" text NOT NULL,
        "estado" varchar(20) NOT NULL DEFAULT 'ENVIADO',
        "enviado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "acuerdos_cobranza" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "credito_id" varchar(100) NOT NULL,
        "tipo" varchar(30) NOT NULL,
        "gestor_id" varchar(100) NOT NULL,
        "nuevo_plazo_meses" int NOT NULL,
        "nueva_tasa_anual" numeric(6,2) NOT NULL,
        "detalle" text NOT NULL,
        "creado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "acuerdos_cobranza";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "recordatorios_cobranza";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cuotas_cobranza";`);
  }
}
