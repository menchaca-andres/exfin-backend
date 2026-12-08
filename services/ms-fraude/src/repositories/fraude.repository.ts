import { MoreThanOrEqual } from 'typeorm';
import { AppDataSource } from '../config/dataSource';
import { IdentidadRobada } from '../entities/IdentidadRobada.entity';
import { IntentoSolicitud } from '../entities/IntentoSolicitud.entity';
import { AlertaFraude, type EstadoAlertaFraude } from '../entities/AlertaFraude.entity';

export class FraudeRepository {
  private get identidadesRepo() {
    return AppDataSource.getRepository(IdentidadRobada);
  }

  private get intentosRepo() {
    return AppDataSource.getRepository(IntentoSolicitud);
  }

  private get alertasRepo() {
    return AppDataSource.getRepository(AlertaFraude);
  }

  async listarIdentidadesRobadas(): Promise<IdentidadRobada[]> {
    return this.identidadesRepo.find({ order: { creadoEn: 'DESC' } });
  }

  async crearIdentidadRobada(data: Partial<IdentidadRobada>): Promise<IdentidadRobada> {
    const entity = this.identidadesRepo.create(data);
    return this.identidadesRepo.save(entity);
  }

  async registrarIntento(data: {
    solicitudId: string;
    ciHash: string;
    dispositivoId: string;
  }): Promise<IntentoSolicitud> {
    const entity = this.intentosRepo.create(data);
    return this.intentosRepo.save(entity);
  }

  async contarIntentosRecientes(
    ciHash: string,
    dispositivoId: string,
    ventanaMinutos: number,
  ): Promise<{ porDocumento: number; porDispositivo: number }> {
    const desde = new Date(Date.now() - ventanaMinutos * 60_000);
    const [porDocumento, porDispositivo] = await Promise.all([
      this.intentosRepo.count({
        where: { ciHash, creadoEn: MoreThanOrEqual(desde) },
      }),
      this.intentosRepo.count({
        where: { dispositivoId, creadoEn: MoreThanOrEqual(desde) },
      }),
    ]);
    return { porDocumento, porDispositivo };
  }

  async crearAlerta(data: Partial<AlertaFraude>): Promise<AlertaFraude> {
    const entity = this.alertasRepo.create(data);
    return this.alertasRepo.save(entity);
  }

  async listarAlertas(filtros?: {
    estado?: EstadoAlertaFraude;
    riesgo?: 'BAJO' | 'MEDIO' | 'ALTO';
  }): Promise<AlertaFraude[]> {
    return this.alertasRepo.find({
      where: {
        ...(filtros?.estado ? { estado: filtros.estado } : {}),
        ...(filtros?.riesgo ? { riesgo: filtros.riesgo } : {}),
      },
      order: { creadoEn: 'DESC' },
      take: 100,
    });
  }

  async obtenerAlertaPorId(id: string): Promise<AlertaFraude | null> {
    return this.alertasRepo.findOne({ where: { id } });
  }

  async actualizarAlerta(alerta: AlertaFraude): Promise<AlertaFraude> {
    return this.alertasRepo.save(alerta);
  }
}
