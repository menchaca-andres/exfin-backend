import type { EntityManager } from 'typeorm';
import type { EducacionNivelPayload } from '@neolend/shared';
import { AppDataSource } from '../config/dataSource';
import { BeneficioEducacionEntity } from '../entities/beneficioEducacion.entity';

export class BeneficioEducacionRepository {
  private getRepo(manager?: EntityManager) {
    return (manager ?? AppDataSource.manager).getRepository(BeneficioEducacionEntity);
  }

  async upsert(
    payload: EducacionNivelPayload,
    manager?: EntityManager,
  ): Promise<BeneficioEducacionEntity> {
    const repo = this.getRepo(manager);
    const entity = repo.create({
      solicitanteId: payload.solicitanteId,
      nivel: payload.nivel,
      puntos: payload.puntos,
      bonificacionTasa: payload.bonificacionTasa,
      cursosCompletados: payload.cursosCompletados,
    });
    return repo.save(entity);
  }

  async findBySolicitanteId(
    solicitanteId: string,
    manager?: EntityManager,
  ): Promise<BeneficioEducacionEntity | null> {
    return this.getRepo(manager).findOne({ where: { solicitanteId } });
  }
}
