import { AppDataSource } from '../config/dataSource';
import { RegistroAuditoria } from '../entities/RegistroAuditoria.entity';

const AUDIT_CHAIN_LOCK_ID = 90012;

export class AuditoriaRepository {
  private get repo() {
    return AppDataSource.getRepository(RegistroAuditoria);
  }

  async buscarPorEventId(eventId: string): Promise<RegistroAuditoria | null> {
    return this.repo.findOne({ where: { eventId } });
  }

  /**
   * Serializes hash-chain appends via PostgreSQL advisory lock inside a transaction
   * so concurrent events never fork prevHash or secuencia.
   */
  async insertarEncadenado(
    builder: (ultimo: RegistroAuditoria | null) => Partial<RegistroAuditoria>,
  ): Promise<{ registro: RegistroAuditoria; duplicado: boolean }> {
    return AppDataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_CHAIN_LOCK_ID]);

      const txRepo = manager.getRepository(RegistroAuditoria);
      const ultimoList = await txRepo.find({
        order: { secuencia: 'DESC' },
        take: 1,
      });
      const ultimo = ultimoList[0] || null;
      const draft = builder(ultimo);

      if (draft.eventId) {
        const existing = await txRepo.findOne({ where: { eventId: draft.eventId } });
        if (existing) {
          return { registro: existing, duplicado: true };
        }
      }

      const entity = txRepo.create(draft);
      const saved = await txRepo.save(entity);
      return { registro: saved, duplicado: false };
    });
  }

  async listarOrdenados(mes?: string): Promise<RegistroAuditoria[]> {
    return this.repo.find({
      where: mes ? { periodoMes: mes } : {},
      order: { secuencia: 'ASC' },
    });
  }

  async listarTodosParaVerificacion(): Promise<RegistroAuditoria[]> {
    return this.repo.find({
      order: { secuencia: 'ASC' },
    });
  }

  async obtenerPorId(id: string): Promise<RegistroAuditoria | null> {
    return this.repo.findOne({ where: { id } });
  }
}
