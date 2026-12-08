import { randomUUID } from 'node:crypto';
import { AppDataSource } from '../config/dataSource';
import { CarteraInversionEntity } from '../entities/CarteraInversion.entity';

const SEED_CARTERA: Array<Omit<CarteraInversionEntity, 'id' | 'creadoEn' | 'actualizadoEn'>> = [
  {
    creditoId: 'CRED-2026-001',
    fondoId: 'FONDO-ANDES-01',
    nombreFondo: 'Fondo Institucional Andes I',
    segmento: 'A_BAJO',
    montoCapitalUsd: 450,
    saldoVigenteUsd: 300,
    tasaAnual: 14.0,
    plazoMeses: 3,
    estado: 'AL_DIA',
    diasMora: 0,
    ingresosCobradosUsd: 158.5,
  },
  {
    creditoId: 'CRED-2026-002',
    fondoId: 'FONDO-ANDES-01',
    nombreFondo: 'Fondo Institucional Andes I',
    segmento: 'B_MEDIO',
    montoCapitalUsd: 1200,
    saldoVigenteUsd: 1200,
    tasaAnual: 16.5,
    plazoMeses: 4,
    estado: 'DESEMBOLSADO',
    diasMora: 0,
    ingresosCobradosUsd: 0,
  },
  {
    creditoId: 'CRED-2026-003',
    fondoId: 'FONDO-ANDES-01',
    nombreFondo: 'Fondo Institucional Andes I',
    segmento: 'C_ALTERNATIVO',
    montoCapitalUsd: 800,
    saldoVigenteUsd: 640,
    tasaAnual: 21.0,
    plazoMeses: 6,
    estado: 'EN_MORA',
    diasMora: 18,
    ingresosCobradosUsd: 185.0,
  },
  {
    creditoId: 'CRED-2026-004',
    fondoId: 'FONDO-ANDES-01',
    nombreFondo: 'Fondo Institucional Andes I',
    segmento: 'A_BAJO',
    montoCapitalUsd: 500,
    saldoVigenteUsd: 250,
    tasaAnual: 13.5,
    plazoMeses: 4,
    estado: 'AL_DIA',
    diasMora: 0,
    ingresosCobradosUsd: 268.0,
  },
  {
    creditoId: 'CRED-2026-005',
    fondoId: 'FONDO-ALTIPLANO-02',
    nombreFondo: 'Fondo Inclusión Altiplano II',
    segmento: 'B_MEDIO',
    montoCapitalUsd: 1500,
    saldoVigenteUsd: 1125,
    tasaAnual: 17.8,
    plazoMeses: 8,
    estado: 'AL_DIA',
    diasMora: 0,
    ingresosCobradosUsd: 412.0,
  },
];

export class InversionistasRepository {
  private memStore: CarteraInversionEntity[] = [];

  private get repo() {
    return AppDataSource.getRepository(CarteraInversionEntity);
  }

  async ensureSeeded(): Promise<void> {
    if (!AppDataSource.isInitialized) {
      if (this.memStore.length === 0) {
        const now = new Date();
        this.memStore = SEED_CARTERA.map((s) => ({
          ...s,
          id: randomUUID(),
          creadoEn: now,
          actualizadoEn: now,
        }));
      }
      return;
    }

    const count = await this.repo.count();
    if (count === 0) {
      await this.repo.save(this.repo.create(SEED_CARTERA));
    }
  }

  async findAllByFondo(fondoId?: string): Promise<CarteraInversionEntity[]> {
    await this.ensureSeeded();
    if (!AppDataSource.isInitialized) {
      return this.memStore
        .filter((c) => (!fondoId || fondoId === 'TODOS' ? true : c.fondoId === fondoId))
        .sort((a, b) => a.creditoId.localeCompare(b.creditoId));
    }
    return this.repo.find({
      where: fondoId && fondoId !== 'TODOS' ? { fondoId } : {},
      order: { creditoId: 'ASC' },
    });
  }

  async findByCreditoId(creditoId: string): Promise<CarteraInversionEntity | null> {
    await this.ensureSeeded();
    if (!AppDataSource.isInitialized) {
      return this.memStore.find((c) => c.creditoId === creditoId) ?? null;
    }
    return this.repo.findOne({ where: { creditoId } });
  }

  async upsertCredito(data: Partial<CarteraInversionEntity> & { creditoId: string }): Promise<CarteraInversionEntity> {
    await this.ensureSeeded();
    const existente = await this.findByCreditoId(data.creditoId);

    if (!AppDataSource.isInitialized) {
      const now = new Date();
      if (existente) {
        Object.assign(existente, data, { actualizadoEn: now });
        return existente;
      }
      const created: CarteraInversionEntity = {
        id: randomUUID(),
        creditoId: data.creditoId,
        fondoId: data.fondoId ?? 'FONDO-ANDES-01',
        nombreFondo: data.nombreFondo ?? 'Fondo Institucional Andes I',
        segmento: data.segmento ?? 'B_MEDIO',
        montoCapitalUsd: data.montoCapitalUsd ?? 0,
        saldoVigenteUsd: data.saldoVigenteUsd ?? data.montoCapitalUsd ?? 0,
        tasaAnual: data.tasaAnual ?? 15,
        plazoMeses: data.plazoMeses ?? 6,
        estado: data.estado ?? 'APROBADO',
        diasMora: data.diasMora ?? 0,
        ingresosCobradosUsd: data.ingresosCobradosUsd ?? 0,
        creadoEn: now,
        actualizadoEn: now,
      };
      this.memStore.unshift(created);
      return created;
    }

    if (existente) {
      Object.assign(existente, data);
      return this.repo.save(existente);
    }
    return this.repo.save(this.repo.create(data));
  }
}
