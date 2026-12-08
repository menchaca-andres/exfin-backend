import { AppDataSource } from '../config/dataSource';
import { Solicitud } from '../entities/Solicitud.entity';
import { PasoSolicitud } from '../entities/PasoSolicitud.entity';

export class SolicitudRepository {
  private get solicitudesRepo() {
    return AppDataSource.getRepository(Solicitud);
  }

  private get pasosRepo() {
    return AppDataSource.getRepository(PasoSolicitud);
  }

  async crearSolicitud(data: Partial<Solicitud>): Promise<Solicitud> {
    const entity = this.solicitudesRepo.create(data);
    return this.solicitudesRepo.save(entity);
  }

  async guardarSolicitud(solicitud: Solicitud): Promise<Solicitud> {
    return this.solicitudesRepo.save(solicitud);
  }

  async registrarPaso(data: Partial<PasoSolicitud>): Promise<PasoSolicitud> {
    const entity = this.pasosRepo.create(data);
    return this.pasosRepo.save(entity);
  }

  async obtenerPorId(id: string): Promise<Solicitud | null> {
    const solicitud = await this.solicitudesRepo.findOne({
      where: { id },
      relations: { pasos: true },
    });
    if (solicitud?.pasos) {
      solicitud.pasos.sort((a, b) => a.orden - b.orden);
    }
    return solicitud;
  }

  async listar(solicitanteId?: string): Promise<Solicitud[]> {
    const list = await this.solicitudesRepo.find({
      where: solicitanteId ? { solicitanteId } : {},
      relations: { pasos: true },
      order: { creadoEn: 'DESC' },
      take: 50,
    });
    for (const item of list) {
      item.pasos?.sort((a, b) => a.orden - b.orden);
    }
    return list;
  }
}
