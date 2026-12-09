import { randomUUID } from 'node:crypto';
import { AppDataSource } from '../config/dataSource';
import {
  AcuerdoPagoEntity,
  CuotaCobranzaEntity,
  RecordatorioCobranzaEntity,
} from '../entities/Cobranza.entities';

export class CobranzaRepository {
  private memCuotas: CuotaCobranzaEntity[] = [];
  private memRecordatorios: RecordatorioCobranzaEntity[] = [];
  private memAcuerdos: AcuerdoPagoEntity[] = [];

  private get cuotasRepo() {
    return AppDataSource.getRepository(CuotaCobranzaEntity);
  }
  private get recordatoriosRepo() {
    return AppDataSource.getRepository(RecordatorioCobranzaEntity);
  }
  private get acuerdosRepo() {
    return AppDataSource.getRepository(AcuerdoPagoEntity);
  }

  async countCuotas(): Promise<number> {
    if (!AppDataSource.isInitialized) return this.memCuotas.length;
    return this.cuotasRepo.count();
  }

  async saveCuotas(items: Partial<CuotaCobranzaEntity>[]): Promise<CuotaCobranzaEntity[]> {
    if (!AppDataSource.isInitialized) {
      const now = new Date();
      const created = items.map((item) => ({
        id: item.id ?? randomUUID(),
        creditoId: item.creditoId ?? '',
        solicitanteId: item.solicitanteId ?? '',
        contactoCliente: item.contactoCliente ?? '+59170000000',
        canalPreferido: item.canalPreferido ?? 'WHATSAPP',
        numeroCuota: item.numeroCuota ?? 1,
        totalCuotas: item.totalCuotas ?? 1,
        montoCuotaUsd: item.montoCuotaUsd ?? 0,
        saldoCreditoUsd: item.saldoCreditoUsd ?? 0,
        fechaVencimiento: item.fechaVencimiento ?? now,
        estado: item.estado ?? 'PENDIENTE',
        diasMora: item.diasMora ?? 0,
        reportadoBuro: item.reportadoBuro ?? false,
        pagadaEn: item.pagadaEn ?? null,
        creadoEn: now,
        actualizadoEn: now,
      }));
      this.memCuotas.push(...created);
      return created;
    }
    return this.cuotasRepo.save(this.cuotasRepo.create(items));
  }

  async updateCuota(cuota: CuotaCobranzaEntity): Promise<CuotaCobranzaEntity> {
    cuota.actualizadoEn = new Date();
    if (!AppDataSource.isInitialized) {
      const idx = this.memCuotas.findIndex((c) => c.id === cuota.id);
      if (idx >= 0) this.memCuotas[idx] = cuota;
      return cuota;
    }
    return this.cuotasRepo.save(cuota);
  }

  async findCuotas(creditoId?: string): Promise<CuotaCobranzaEntity[]> {
    if (!AppDataSource.isInitialized) {
      return this.memCuotas
        .filter((c) => (!creditoId ? true : c.creditoId === creditoId))
        .sort((a, b) => a.creditoId.localeCompare(b.creditoId) || a.numeroCuota - b.numeroCuota);
    }
    return this.cuotasRepo.find({
      where: creditoId ? { creditoId } : {},
      order: { creditoId: 'ASC', numeroCuota: 'ASC' },
    });
  }

  async findCuotaById(id: string): Promise<CuotaCobranzaEntity | null> {
    if (!AppDataSource.isInitialized) {
      return this.memCuotas.find((c) => c.id === id) ?? null;
    }
    return this.cuotasRepo.findOne({ where: { id } });
  }

  async saveRecordatorio(
    item: Partial<RecordatorioCobranzaEntity>,
  ): Promise<RecordatorioCobranzaEntity> {
    if (!AppDataSource.isInitialized) {
      const created: RecordatorioCobranzaEntity = {
        id: randomUUID(),
        creditoId: item.creditoId ?? '',
        cuotaId: item.cuotaId ?? '',
        tipo: item.tipo ?? 'PREVENTIVO_3D',
        canal: item.canal ?? 'WHATSAPP',
        mensaje: item.mensaje ?? '',
        estado: 'ENVIADO',
        enviadoEn: new Date(),
      };
      this.memRecordatorios.unshift(created);
      return created;
    }
    return this.recordatoriosRepo.save(this.recordatoriosRepo.create(item));
  }

  async findRecordatorios(limit = 30): Promise<RecordatorioCobranzaEntity[]> {
    if (!AppDataSource.isInitialized) {
      return this.memRecordatorios.slice(0, limit);
    }
    return this.recordatoriosRepo.find({
      order: { enviadoEn: 'DESC' },
      take: limit,
    });
  }

  async saveAcuerdo(item: Partial<AcuerdoPagoEntity>): Promise<AcuerdoPagoEntity> {
    if (!AppDataSource.isInitialized) {
      const created: AcuerdoPagoEntity = {
        id: randomUUID(),
        creditoId: item.creditoId ?? '',
        tipo: item.tipo ?? 'ACUERDO_PAGO',
        gestorId: item.gestorId ?? 'gestor-demo',
        nuevoPlazoMeses: item.nuevoPlazoMeses ?? 6,
        nuevaTasaAnual: item.nuevaTasaAnual ?? 14.5,
        detalle: item.detalle ?? '',
        creadoEn: new Date(),
      };
      this.memAcuerdos.unshift(created);
      return created;
    }
    return this.acuerdosRepo.save(this.acuerdosRepo.create(item));
  }

  async findAcuerdos(): Promise<AcuerdoPagoEntity[]> {
    if (!AppDataSource.isInitialized) {
      return [...this.memAcuerdos];
    }
    return this.acuerdosRepo.find({ order: { creadoEn: 'DESC' } });
  }

  async replacePendientesCredito(
    creditoId: string,
    nuevasCuotas: Partial<CuotaCobranzaEntity>[],
  ): Promise<CuotaCobranzaEntity[]> {
    if (!AppDataSource.isInitialized) {
      this.memCuotas = this.memCuotas.filter(
        (c) => !(c.creditoId === creditoId && c.estado !== 'PAGADA'),
      );
      return this.saveCuotas(nuevasCuotas);
    }
    await this.cuotasRepo
      .createQueryBuilder()
      .delete()
      .where('credito_id = :creditoId AND estado != :pagada', {
        creditoId,
        pagada: 'PAGADA',
      })
      .execute();
    return this.saveCuotas(nuevasCuotas);
  }
}
