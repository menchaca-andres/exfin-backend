import type { MigrationInterface, QueryRunner } from 'typeorm';
import { ActiveEntity, ModelEntity } from '../entities/scoring.entity';
import { seedModels } from '../services/model.service';

export class CreateScoringTables1765220100000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query("CREATE TABLE scoring_models (slot varchar PRIMARY KEY CHECK (slot IN ('BLUE', 'GREEN')), version varchar UNIQUE NOT NULL, intercepto double precision NOT NULL, pesos jsonb NOT NULL, promedios jsonb NOT NULL, umbral integer NOT NULL)");
    await runner.manager.getRepository(ModelEntity).insert(seedModels);
    await runner.query('CREATE TABLE scoring_active_model (id integer PRIMARY KEY CHECK (id = 1), slot varchar NOT NULL REFERENCES scoring_models(slot))');
    await runner.manager.getRepository(ActiveEntity).insert({ id: 1, slot: 'BLUE' });
    await runner.query('CREATE TABLE scoring_evaluations (id uuid PRIMARY KEY, solicitud_id varchar UNIQUE NOT NULL, payload text NOT NULL, demografia text, created_at timestamptz NOT NULL, published_at timestamptz)');
    await runner.query('CREATE INDEX scoring_pending_events ON scoring_evaluations (created_at) WHERE published_at IS NULL');
    await runner.query('CREATE INDEX scoring_evaluation_date ON scoring_evaluations (created_at)');
    await runner.query('CREATE TABLE scoring_education (solicitante_id varchar PRIMARY KEY, nivel integer NOT NULL, updated_at timestamptz NOT NULL)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE scoring_evaluations, scoring_education, scoring_active_model, scoring_models');
  }
}
