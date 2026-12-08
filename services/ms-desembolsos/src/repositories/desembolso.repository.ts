import { AppError, type CanalDesembolso } from '@neolend/shared';
import { AppDataSource } from '../config/dataSource';
import {
  DesembolsoEntity,
  type EstadoDesembolso,
} from '../entities/desembolso.entity';
import { DesembolsoIntentoEntity } from '../entities/desembolsoIntento.entity';

export interface DesembolsoFilters {
  estado?: EstadoDesembolso;
  canal?: CanalDesembolso;
  creditoId?: string;
  solicitanteId?: string;
  fondoId?: string;
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeErr = err as { code?: string; driverError?: { code?: string } };
  return maybeErr.code === '23505' || maybeErr.driverError?.code === '23505';
}

export class DesembolsoRepository {
  private get repo() {
    return AppDataSource.getRepository(DesembolsoEntity);
  }

  private get intentoRepo() {
    return AppDataSource.getRepository(DesembolsoIntentoEntity);
  }

  async findByReferenciaUnica(referenciaUnica: string): Promise<DesembolsoEntity | null> {
    return this.repo.findOne({
      where: { referenciaUnica },
      relations: { historialIntentos: true },
      order: { historialIntentos: { numeroIntento: 'ASC' } },
    });
  }

  async findById(id: string): Promise<DesembolsoEntity | null> {
    return this.repo.findOne({
      where: { id },
      relations: { historialIntentos: true },
      order: { historialIntentos: { numeroIntento: 'ASC' } },
    });
  }

  async findByCreditoId(creditoId: string): Promise<DesembolsoEntity | null> {
    return this.repo.findOne({
      where: { creditoId },
      relations: { historialIntentos: true },
      order: { historialIntentos: { numeroIntento: 'ASC' } },
    });
  }

  async findAll(filters: DesembolsoFilters = {}): Promise<DesembolsoEntity[]> {
    const qb = this.repo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.historialIntentos', 'i')
      .orderBy('d.created_at', 'DESC')
      .addOrderBy('i.numero_intento', 'ASC');

    if (filters.estado) {
      qb.andWhere('d.estado = :estado', { estado: filters.estado });
    }
    if (filters.canal) {
      qb.andWhere('d.canal = :canal', { canal: filters.canal });
    }
    if (filters.creditoId) {
      qb.andWhere('d.credito_id = :creditoId', { creditoId: filters.creditoId });
    }
    if (filters.solicitanteId) {
      qb.andWhere('d.solicitante_id = :solicitanteId', {
        solicitanteId: filters.solicitanteId,
      });
    }
    if (filters.fondoId) {
      qb.andWhere('d.fondo_id = :fondoId', { fondoId: filters.fondoId });
    }

    return qb.getMany();
  }

  async createIdempotent(
    data: Partial<DesembolsoEntity>,
  ): Promise<{ entity: DesembolsoEntity; created: boolean }> {
    try {
      const entity = this.repo.create(data);
      const saved = await this.repo.save(entity);
      return { entity: saved, created: true };
    } catch (err) {
      if (isUniqueViolation(err) && data.referenciaUnica) {
        const existing = await this.findByReferenciaUnica(data.referenciaUnica);
        if (existing) {
          return { entity: existing, created: false };
        }
      }
      throw err;
    }
  }

  async save(entity: DesembolsoEntity): Promise<DesembolsoEntity> {
    return this.repo.save(entity);
  }

  async registrarIntento(
    data: Partial<DesembolsoIntentoEntity>,
  ): Promise<DesembolsoIntentoEntity> {
    const intento = this.intentoRepo.create(data);
    return this.intentoRepo.save(intento);
  }

  async requireById(id: string): Promise<DesembolsoEntity> {
    const found = await this.findById(id);
    if (!found) {
      throw new AppError('DESEMBOLSO_NOT_FOUND', `Desembolso ${id} no encontrado`, 404);
    }
    return found;
  }
}
