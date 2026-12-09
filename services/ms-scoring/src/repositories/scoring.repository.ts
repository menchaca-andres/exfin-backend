import { IsNull, MoreThanOrEqual, LessThan, And } from 'typeorm';
import { AppDataSource } from '../config/dataSource';
import { ActiveEntity, EducationEntity, EvaluationEntity, ModelEntity, type Evaluation } from '../entities/scoring.entity';
import type { Slot } from '../services/model.service';
import type { EducacionNivelPayload } from '@neolend/shared';

export const scoringRepository = {
  async model() {
    const active = await AppDataSource.getRepository(ActiveEntity).findOneByOrFail({ id: 1 });
    return AppDataSource.getRepository(ModelEntity).findOneByOrFail({ slot: active.slot });
  },
  async activate(slot: Slot) {
    const model = await AppDataSource.getRepository(ModelEntity).findOneByOrFail({ slot });
    await AppDataSource.getRepository(ActiveEntity).update(1, { slot });
    return model;
  },
  async evaluation(solicitudId: string) {
    return AppDataSource.getRepository(EvaluationEntity).findOneBy({ solicitudId });
  },
  async insert(evaluation: Evaluation) {
    await AppDataSource.getRepository(EvaluationEntity).createQueryBuilder()
      .insert().values(evaluation).onConflict('("solicitud_id") DO NOTHING').execute();
    return this.evaluation(evaluation.solicitudId);
  },
  recent() {
    return AppDataSource.getRepository(EvaluationEntity).find({ order: { createdAt: 'DESC' }, take: 20 });
  },
  month(start: Date, end: Date) {
    return AppDataSource.getRepository(EvaluationEntity).findBy({ createdAt: And(MoreThanOrEqual(start), LessThan(end)) });
  },
  async education(solicitanteId: string) {
    const entry = await AppDataSource.getRepository(EducationEntity).findOneBy({ solicitanteId });
    return entry?.nivel ?? 0;
  },
  async updateEducation(payload: EducacionNivelPayload, date: Date) {
    await AppDataSource.query(
      `INSERT INTO scoring_education (solicitante_id, nivel, updated_at) VALUES ($1, $2, $3)
      ON CONFLICT (solicitante_id) DO UPDATE SET nivel = EXCLUDED.nivel, updated_at = EXCLUDED.updated_at
      WHERE scoring_education.updated_at <= EXCLUDED.updated_at`,
      [payload.solicitanteId, payload.nivel, date],
    );
  },
  async dispatch(publish: (evaluation: Evaluation) => Promise<void>) {
    return AppDataSource.transaction(async manager => {
      const repository = manager.getRepository(EvaluationEntity);
      const pending = await repository.findOne({
        where: { publishedAt: IsNull() }, order: { createdAt: 'ASC' },
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
      });
      if (!pending) return false;
      await publish(pending);
      await repository.update(pending.id, { publishedAt: new Date() });
      return true;
    });
  },
};
