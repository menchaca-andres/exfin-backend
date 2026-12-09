import type { EntityManager } from 'typeorm';
import { AppDataSource } from '../config/dataSource';
import {
  CreditoProyeccionEntity,
  type EstadoCredito,
} from '../entities/creditoProyeccion.entity';
import type { CreditoState } from '../domain/credito.aggregate';

export interface CreditoQueryFilters {
  estado?: EstadoCredito;
  soloRevisionManual?: boolean;
  solicitanteId?: string;
  fondoId?: string;
  solicitudId?: string;
}

export class CreditoProyeccionRepository {
  private getRepo(manager?: EntityManager) {
    return (manager ?? AppDataSource.manager).getRepository(CreditoProyeccionEntity);
  }

  async upsertFromState(
    state: CreditoState,
    manager?: EntityManager,
  ): Promise<CreditoProyeccionEntity> {
    const repo = this.getRepo(manager);
    const entity = repo.create({
      creditoId: state.creditoId,
      solicitudId: state.solicitudId,
      solicitanteId: state.solicitanteId,
      nombreSolicitante: state.nombreSolicitante,
      documentoSolicitante: state.documentoSolicitante,
      documentoHash: state.documentoHash,
      fondoId: state.fondoId,
      montoUsd: state.montoUsd,
      plazoMeses: state.plazoMeses,
      tasaAnualBase: state.tasaAnualBase,
      bonificacionTasa: state.bonificacionTasa,
      tasaAnualFinal: state.tasaAnualFinal,
      canalDesembolso: state.canalDesembolso,
      cuentaDestino: state.cuentaDestino,
      estado: state.estado,
      aprobacionAutomatica: state.aprobacionAutomatica,
      requiereRevisionManual: state.requiereRevisionManual,
      motivosEscalamiento: state.motivosEscalamiento,
      puntajeScore: state.puntajeScore,
      probabilidadIncumplimiento: state.probabilidadIncumplimiento,
      resultadoScoring: state.resultadoScoring,
      buroEstado: state.buroEstado,
      modeloVersion: state.modeloVersion,
      shapValues: state.shapValues,
      fuentesResumen: state.fuentesResumen,
      alertaFraude: state.alertaFraude,
      acuerdosCobranza: state.acuerdosCobranza,
      motivoRechazo: state.motivoRechazo,
      revisadoPor: state.revisadoPor,
      comentarioAnalista: state.comentarioAnalista,
      tiempoTotalMs: state.tiempoTotalMs,
      ultimaVersion: state.version,
      solicitudIniciadaEn: state.solicitudIniciadaEn,
      decididoEn: state.decididoEn,
    });

    return repo.save(entity);
  }

  async findById(creditoId: string, manager?: EntityManager): Promise<CreditoProyeccionEntity | null> {
    return this.getRepo(manager).findOne({ where: { creditoId } });
  }

  async findBySolicitudId(
    solicitudId: string,
    manager?: EntityManager,
  ): Promise<CreditoProyeccionEntity | null> {
    return this.getRepo(manager).findOne({ where: { solicitudId } });
  }

  async findAll(filters: CreditoQueryFilters = {}): Promise<CreditoProyeccionEntity[]> {
    const qb = this.getRepo().createQueryBuilder('c');

    if (filters.estado) {
      qb.andWhere('c.estado = :estado', { estado: filters.estado });
    }
    if (filters.soloRevisionManual) {
      qb.andWhere('c.estado = :revEstado', { revEstado: 'EN_REVISION_MANUAL' });
    }
    if (filters.solicitanteId) {
      qb.andWhere('c.solicitante_id = :solicitanteId', {
        solicitanteId: filters.solicitanteId,
      });
    }
    if (filters.fondoId) {
      qb.andWhere('c.fondo_id = :fondoId', { fondoId: filters.fondoId });
    }
    if (filters.solicitudId) {
      qb.andWhere('c.solicitud_id = :solicitudId', { solicitudId: filters.solicitudId });
    }

    qb.orderBy('c.created_at', 'DESC');
    return qb.getMany();
  }

  async getStats() {
    const all = await this.getRepo().find();
    const aprobadosAuto = all.filter((c) => c.estado === 'APROBADO' && c.aprobacionAutomatica);
    const aprobadosManual = all.filter((c) => c.estado === 'APROBADO' && !c.aprobacionAutomatica);
    const enRevision = all.filter((c) => c.estado === 'EN_REVISION_MANUAL');
    const rechazados = all.filter((c) => c.estado === 'RECHAZADO');
    const reestructurados = all.filter((c) => c.estado === 'REESTRUCTURADO');

    const tiemposAuto = aprobadosAuto
      .map((c) => c.tiempoTotalMs)
      .filter((t): t is number => typeof t === 'number' && t >= 0);

    const promedioTiempoAutoMs =
      tiemposAuto.length > 0
        ? Math.round(tiemposAuto.reduce((acc, t) => acc + t, 0) / tiemposAuto.length)
        : 0;

    const montoAprobadoTotalUsd = all
      .filter((c) => c.estado === 'APROBADO' || c.estado === 'REESTRUCTURADO')
      .reduce((acc, c) => acc + Number(c.montoUsd), 0);

    return {
      totalCreditos: all.length,
      aprobadosAutomaticos: aprobadosAuto.length,
      aprobadosManuales: aprobadosManual.length,
      enRevisionManual: enRevision.length,
      rechazados: rechazados.length,
      reestructurados: reestructurados.length,
      promedioTiempoAutoMs,
      slaAutoCumplido: tiemposAuto.every((t) => t < 90_000),
      montoAprobadoTotalUsd: Number(montoAprobadoTotalUsd.toFixed(2)),
    };
  }
}
