import type { EntityManager } from 'typeorm';
import { AppError } from '@neolend/shared';
import { AppDataSource } from '../config/dataSource';
import { CreditoEventEntity } from '../entities/creditoEvent.entity';
import { CreditoSnapshotEntity } from '../entities/creditoSnapshot.entity';
import type { CreditoDomainEvent } from '../domain/credito.aggregate';

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeErr = err as { code?: string; driverError?: { code?: string } };
  return maybeErr.code === '23505' || maybeErr.driverError?.code === '23505';
}

export class CreditoEventRepository {
  private getEventRepo(manager?: EntityManager) {
    return (manager ?? AppDataSource.manager).getRepository(CreditoEventEntity);
  }

  private getSnapshotRepo(manager?: EntityManager) {
    return (manager ?? AppDataSource.manager).getRepository(CreditoSnapshotEntity);
  }

  async getCurrentVersion(creditoId: string, manager?: EntityManager): Promise<number> {
    const repo = this.getEventRepo(manager);
    const row = await repo
      .createQueryBuilder('e')
      .select('COALESCE(MAX(e.version), 0)', 'maxVersion')
      .where('e.credito_id = :creditoId', { creditoId })
      .getRawOne<{ maxVersion: string | number }>();
    return Number(row?.maxVersion ?? 0);
  }

  /**
   * Append-only insert with optimistic concurrency verification.
   * Enforces BOTH an explicit version check and the PostgreSQL UNIQUE (credito_id, version) constraint.
   */
  async appendEvents(
    creditoId: string,
    expectedVersion: number,
    events: CreditoDomainEvent[],
    manager?: EntityManager,
  ): Promise<CreditoEventEntity[]> {
    if (events.length === 0) return [];

    const repo = this.getEventRepo(manager);
    const currentVersion = await this.getCurrentVersion(creditoId, manager);

    if (currentVersion !== expectedVersion) {
      throw new AppError(
        'CONCURRENCY_CONFLICT',
        `Conflicto de concurrencia optimista en crédito ${creditoId}: versión esperada ${expectedVersion}, versión actual ${currentVersion}`,
        409,
        { creditoId, expectedVersion, currentVersion },
      );
    }

    const entities = events.map((evt) =>
      repo.create({
        creditoId,
        version: evt.version,
        eventType: evt.eventType,
        payload: evt.payload,
        actorId: evt.actorId ?? null,
        actorRol: evt.actorRol ?? null,
        correlationId: evt.correlationId ?? null,
        externalEventId: evt.externalEventId ?? null,
        occurredAt: evt.occurredAt,
      }),
    );

    try {
      return await repo.save(entities);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError(
          'CONCURRENCY_CONFLICT',
          `Conflicto de versión o evento duplicado en event store para crédito ${creditoId}`,
          409,
          { creditoId, expectedVersion },
        );
      }
      throw err;
    }
  }

  async findByCreditoId(
    creditoId: string,
    upToDate?: Date,
    manager?: EntityManager,
  ): Promise<CreditoEventEntity[]> {
    const repo = this.getEventRepo(manager);
    const qb = repo
      .createQueryBuilder('e')
      .where('e.credito_id = :creditoId', { creditoId })
      .orderBy('e.version', 'ASC');

    if (upToDate) {
      qb.andWhere('e.occurred_at <= :upToDate', { upToDate });
    }

    return qb.getMany();
  }

  async existsByExternalEventId(
    externalEventId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = this.getEventRepo(manager);
    const count = await repo.count({ where: { externalEventId } });
    return count > 0;
  }

  async saveSnapshot(
    creditoId: string,
    version: number,
    estadoSnapshot: Record<string, unknown>,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = this.getSnapshotRepo(manager);
    const snapshot = repo.create({
      creditoId,
      version,
      estadoSnapshot,
    });
    try {
      await repo.save(snapshot);
    } catch (err) {
      if (!isUniqueViolation(err)) {
        throw err;
      }
    }
  }
}
