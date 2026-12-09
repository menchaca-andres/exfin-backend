import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitInversionistas1733680002000 implements MigrationInterface {
  name = 'InitInversionistas1733680002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cartera_inversionistas" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "credito_id" varchar(100) NOT NULL UNIQUE,
        "fondo_id" varchar(80) NOT NULL,
        "nombre_fondo" varchar(120) NOT NULL DEFAULT 'Fondo Institucional Andes I',
        "segmento" varchar(30) NOT NULL DEFAULT 'B_MEDIO',
        "monto_capital_usd" numeric(12,2) NOT NULL,
        "saldo_vigente_usd" numeric(12,2) NOT NULL,
        "tasa_anual" numeric(6,2) NOT NULL,
        "plazo_meses" int NOT NULL DEFAULT 6,
        "estado" varchar(25) NOT NULL DEFAULT 'DESEMBOLSADO',
        "dias_mora" int NOT NULL DEFAULT 0,
        "ingresos_cobrados_usd" numeric(12,2) NOT NULL DEFAULT 0,
        "creado_en" timestamptz NOT NULL DEFAULT now(),
        "actualizado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "cartera_inversionistas";`);
  }
}
