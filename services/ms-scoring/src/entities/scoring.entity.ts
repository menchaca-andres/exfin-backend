import { EntitySchema } from 'typeorm';
import { EncryptedColumnTransformer } from '@neolend/shared';
import type { Model, Slot } from '../services/model.service';

export const ModelEntity = new EntitySchema<Model>({
  name: 'ScoringModel', tableName: 'scoring_models',
  columns: {
    slot: { type: 'varchar', primary: true }, version: { type: 'varchar' },
    intercepto: { type: 'double precision' }, pesos: { type: 'jsonb' },
    promedios: { type: 'jsonb' }, umbral: { type: 'int' },
  },
});

export const ActiveEntity = new EntitySchema<{ id: number; slot: Slot }>({
  name: 'ActiveScoringModel', tableName: 'scoring_active_model',
  columns: { id: { type: 'int', primary: true }, slot: { type: 'varchar' } },
});

export interface Evaluation {
  id: string;
  solicitudId: string;
  payload: string;
  demografia: string | null;
  createdAt: Date;
  publishedAt: Date | null;
}

export const EvaluationEntity = new EntitySchema<Evaluation>({
  name: 'ScoringEvaluation', tableName: 'scoring_evaluations',
  columns: {
    id: { type: 'uuid', primary: true },
    solicitudId: { type: 'varchar', name: 'solicitud_id', unique: true },
    payload: { type: 'text', transformer: EncryptedColumnTransformer },
    demografia: { type: 'text', nullable: true, transformer: EncryptedColumnTransformer },
    createdAt: { type: 'timestamptz', name: 'created_at' },
    publishedAt: { type: 'timestamptz', nullable: true, name: 'published_at' },
  },
});

export const EducationEntity = new EntitySchema<{ solicitanteId: string; nivel: number; updatedAt: Date }>({
  name: 'ScoringEducation', tableName: 'scoring_education',
  columns: {
    solicitanteId: { type: 'varchar', name: 'solicitante_id', primary: true },
    nivel: { type: 'int' }, updatedAt: { type: 'timestamptz', name: 'updated_at' },
  },
});
