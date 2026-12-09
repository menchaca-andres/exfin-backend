import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitEducacion1733680003000 implements MigrationInterface {
  name = 'InitEducacion1733680003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cursos_educacion" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "codigo" varchar(40) NOT NULL UNIQUE,
        "titulo" varchar(140) NOT NULL,
        "descripcion" text NOT NULL,
        "duracion_minutos" int NOT NULL DEFAULT 5,
        "puntos_otorgados" int NOT NULL DEFAULT 100,
        "insignia" varchar(80) NOT NULL,
        "preguntas" jsonb NOT NULL,
        "creado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "progreso_educacion" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "solicitante_id" varchar(100) NOT NULL UNIQUE,
        "puntos" int NOT NULL DEFAULT 0,
        "nivel" int NOT NULL DEFAULT 1,
        "bonificacion_tasa" numeric(5,2) NOT NULL DEFAULT 0,
        "cursos_completados" jsonb NOT NULL DEFAULT '[]',
        "insignias" jsonb NOT NULL DEFAULT '[]',
        "actualizado_en" timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "progreso_educacion";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cursos_educacion";`);
  }
}
