import { AppError, blindIndex, type CanalDesembolso, type MetadataDemografica, type UserContext } from '@neolend/shared';
import { SolicitudRepository } from '../repositories/solicitud.repository';
import { DownstreamClient } from '../clients/downstream.client';
import type { EstadoSolicitud, Solicitud } from '../entities/Solicitud.entity';

export interface CrearSolicitudInput {
  documentoImagenBase64: string;
  documentoNombreArchivo: string;
  montoUsd: number;
  plazoMeses: number;
  canalDesembolso: CanalDesembolso;
  cuentaDestino: string;
  dispositivoId: string;
  perfilDemo?: string;
}

const SLA_3_MIN_MS = 180_000;

function calcularEdad(fechaNacimiento?: string): number | undefined {
  if (!fechaNacimiento) return undefined;
  const birth = new Date(fechaNacimiento);
  if (Number.isNaN(birth.getTime())) return undefined;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return age;
}

export class SolicitudService {
  constructor(
    private readonly repo = new SolicitudRepository(),
    private readonly downstream = new DownstreamClient(),
  ) { }

  async crearYOrquestar(
    input: CrearSolicitudInput,
    user: UserContext,
  ): Promise<Record<string, unknown>> {
    const startMs = Date.now();

    // Create initial encrypted application record
    const solicitud = await this.repo.crearSolicitud({
      solicitanteId: user.userId,
      documentoImagenBase64: input.documentoImagenBase64,
      documentoNombreArchivo: input.documentoNombreArchivo,
      montoUsd: input.montoUsd,
      plazoMeses: input.plazoMeses,
      canalDesembolso: input.canalDesembolso,
      cuentaDestino: input.cuentaDestino,
      dispositivoId: input.dispositivoId,
      estado: 'EN_PROCESO',
      procesamientoLocal: true,
    });

    // STEP 1: In-country OCR extraction (image never leaves the country)
    const ocrStart = Date.now();
    const ocr = await this.downstream.ejecutarOcrLocal({
      imagenBase64: input.documentoImagenBase64,
      nombreArchivo: input.documentoNombreArchivo,
      perfilDemo: input.perfilDemo,
      user,
    });
    const metadataDemografica: MetadataDemografica = {
      sexo: ocr.sexo,
      edad: calcularEdad(ocr.fechaNacimiento),
      zona: ocr.zona,
    };

    solicitud.ci = ocr.ci;
    solicitud.ciHash = blindIndex(ocr.ci);
    solicitud.nombreCompleto = ocr.nombre;
    solicitud.fechaNacimiento = ocr.fechaNacimiento;
    solicitud.metadataDemografica = metadataDemografica;
    await this.repo.guardarSolicitud(solicitud);

    await this.repo.registrarPaso({
      solicitudId: solicitud.id,
      orden: 1,
      paso: 'DOCUMENTO_OCR',
      estado: 'COMPLETADO',
      duracionMs: Date.now() - ocrStart,
      detalle: {
        fuente: ocr.fuente,
        dataResidency: 'LOCAL_IN_COUNTRY',
        nombreDetectado: ocr.nombre,
        ciMasked: `****${ocr.ci.slice(-3)}`,
        dimensionesVector: ocr.vectorBiometrico.length,
      },
    });

    // STEP 2: Real-time biometric & velocity fraud verification (ms-fraude)
    const fraudeStart = Date.now();
    let fraudeRes;
    try {
      fraudeRes = await this.downstream.evaluarFraude({
        solicitudId: solicitud.id,
        ci: ocr.ci,
        vectorBiometrico: ocr.vectorBiometrico,
        dispositivoId: input.dispositivoId,
        user,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ms-fraude unavailable';
      await this.repo.registrarPaso({
        solicitudId: solicitud.id,
        orden: 2,
        paso: 'VERIFICACION_FRAUDE',
        estado: 'ERROR',
        duracionMs: Date.now() - fraudeStart,
        detalle: { error: msg },
      });
      return this.finalizar(solicitud, 'ERROR_INTEGRACION', startMs, { error: msg });
    }

    solicitud.fraudeRiesgo = fraudeRes.riesgo;
    solicitud.fraudeAlertaId = fraudeRes.alertaId;

    if (fraudeRes.bloqueado || fraudeRes.riesgo === 'ALTO') {
      await this.repo.registrarPaso({
        solicitudId: solicitud.id,
        orden: 2,
        paso: 'VERIFICACION_FRAUDE',
        estado: 'BLOQUEADO',
        duracionMs: Date.now() - fraudeStart,
        detalle: {
          riesgo: fraudeRes.riesgo,
          similitudBiometrica: fraudeRes.similitudBiometrica,
          motivos: fraudeRes.motivos,
          alertaId: fraudeRes.alertaId,
          procesamientoLocal: true,
        },
      });
      return this.finalizar(solicitud, 'BLOQUEADA_FRAUDE', startMs, {
        motivo: 'Solicitud bloqueada por alerta de fraude de riesgo ALTO para revision de analista',
        alertaId: fraudeRes.alertaId,
        motivos: fraudeRes.motivos,
      });
    }

    await this.repo.registrarPaso({
      solicitudId: solicitud.id,
      orden: 2,
      paso: 'VERIFICACION_FRAUDE',
      estado: 'COMPLETADO',
      duracionMs: Date.now() - fraudeStart,
      detalle: {
        riesgo: fraudeRes.riesgo,
        similitudBiometrica: fraudeRes.similitudBiometrica,
        motivos: fraudeRes.motivos,
        alertaId: fraudeRes.alertaId,
        procesamientoLocal: true,
      },
    });

    // STEP 3: Explainable ML Scoring (ms-scoring)
    const scoringStart = Date.now();
    let scoringRes;
    try {
      scoringRes = await this.downstream.solicitarScoring({
        solicitudId: solicitud.id,
        solicitanteId: user.userId,
        ci: ocr.ci,
        montoUsd: input.montoUsd,
        plazoMeses: input.plazoMeses,
        metadataDemografica,
        user,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ms-scoring unavailable';
      await this.repo.registrarPaso({
        solicitudId: solicitud.id,
        orden: 3,
        paso: 'SCORING',
        estado: 'ERROR',
        duracionMs: Date.now() - scoringStart,
        detalle: { error: msg },
      });
      return this.finalizar(solicitud, 'ERROR_INTEGRACION', startMs, {
        etapaFallida: 'SCORING',
        error: msg,
      });
    }

    solicitud.puntajeScore = typeof scoringRes.puntaje === 'number' ? scoringRes.puntaje : null;
    await this.repo.registrarPaso({
      solicitudId: solicitud.id,
      orden: 3,
      paso: 'SCORING',
      estado: 'COMPLETADO',
      duracionMs: Date.now() - scoringStart,
      detalle: {
        puntaje: scoringRes.puntaje,
        resultado: scoringRes.resultado,
        modeloVersion: scoringRes.modeloVersion,
        modeloSlot: scoringRes.modeloSlot,
        buroEstado: scoringRes.buroEstado,
      },
    });

    // STEP 4: Credit Decision Command (ms-creditos)
    const creditoStart = Date.now();
    let creditoRes;
    try {
      creditoRes = await this.downstream.enviarComandoCredito({
        solicitudId: solicitud.id,
        solicitanteId: user.userId,
        ci: ocr.ci,
        montoUsd: input.montoUsd,
        plazoMeses: input.plazoMeses,
        canalDesembolso: input.canalDesembolso,
        cuentaDestino: input.cuentaDestino,
        fraudeRiesgo: fraudeRes.riesgo,
        fraudeAlertaId: fraudeRes.alertaId,
        scoring: scoringRes,
        iniciadoEnMs: startMs,
        user,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ms-creditos unavailable';
      await this.repo.registrarPaso({
        solicitudId: solicitud.id,
        orden: 4,
        paso: 'DECISION_CREDITO',
        estado: 'ERROR',
        duracionMs: Date.now() - creditoStart,
        detalle: { error: msg },
      });
      return this.finalizar(solicitud, 'ERROR_INTEGRACION', startMs, {
        etapaFallida: 'DECISION_CREDITO',
        error: msg,
      });
    }

    solicitud.creditoId = creditoRes.creditoId || creditoRes.id || null;
    const estadoCredito = String(creditoRes.estado || '').toUpperCase();
    let estadoFinal: EstadoSolicitud = 'EN_REVISION_MANUAL';
    if (estadoCredito.includes('RECHAZ')) {
      estadoFinal = 'RECHAZADA';
    } else if (creditoRes.aprobacionAutomatica || estadoCredito.includes('APROBAD')) {
      estadoFinal = 'APROBADA_AUTOMATICA';
    }

    await this.repo.registrarPaso({
      solicitudId: solicitud.id,
      orden: 4,
      paso: 'DECISION_CREDITO',
      estado: 'COMPLETADO',
      duracionMs: Date.now() - creditoStart,
      detalle: {
        creditoId: solicitud.creditoId,
        estadoCredito: creditoRes.estado,
        aprobacionAutomatica: creditoRes.aprobacionAutomatica ?? false,
        tasaAnualFinal: creditoRes.tasaAnualFinal,
      },
    });

    return this.finalizar(solicitud, estadoFinal, startMs, {
      credito: creditoRes,
      scoring: {
        puntaje: scoringRes.puntaje,
        modeloVersion: scoringRes.modeloVersion,
        buroEstado: scoringRes.buroEstado,
      },
    });
  }

  private async finalizar(
    solicitud: Solicitud,
    estado: EstadoSolicitud,
    startMs: number,
    resumen: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const tiempoTotalMs = Date.now() - startMs;
    solicitud.estado = estado;
    solicitud.tiempoTotalMs = tiempoTotalMs;
    solicitud.cumpleSla3Min = tiempoTotalMs < SLA_3_MIN_MS;
    solicitud.decisionResumen = resumen;
    await this.repo.guardarSolicitud(solicitud);

    const fresh = await this.repo.obtenerPorId(solicitud.id);
    return this.toSafeDto(fresh || solicitud);
  }

  async obtenerPorId(id: string, user: UserContext): Promise<Record<string, unknown>> {
    const solicitud = await this.repo.obtenerPorId(id);
    if (!solicitud) {
      throw new AppError('SOLICITUD_NOT_FOUND', `Application ${id} not found`, 404);
    }
    if (user.rol === 'SOLICITANTE' && solicitud.solicitanteId !== user.userId) {
      throw new AppError('FORBIDDEN', 'Cannot access another applicant application', 403);
    }
    return this.toSafeDto(solicitud);
  }

  async listar(user: UserContext): Promise<Record<string, unknown>[]> {
    const filterUser = user.rol === 'SOLICITANTE' ? user.userId : undefined;
    const list = await this.repo.listar(filterUser);
    return list.map((s) => this.toSafeDto(s));
  }

  private toSafeDto(s: Solicitud): Record<string, unknown> {
    return {
      id: s.id,
      solicitanteId: s.solicitanteId,
      ci: s.ci,
      ciHash: s.ciHash,
      nombreCompleto: s.nombreCompleto,
      fechaNacimiento: s.fechaNacimiento,
      documentoNombreArchivo: s.documentoNombreArchivo,
      montoUsd: s.montoUsd,
      plazoMeses: s.plazoMeses,
      canalDesembolso: s.canalDesembolso,
      cuentaDestino: s.cuentaDestino,
      dispositivoId: s.dispositivoId,
      estado: s.estado,
      fraudeRiesgo: s.fraudeRiesgo,
      fraudeAlertaId: s.fraudeAlertaId,
      puntajeScore: s.puntajeScore,
      creditoId: s.creditoId,
      decisionResumen: s.decisionResumen,
      metadataDemografica: s.metadataDemografica,
      procesamientoLocal: s.procesamientoLocal,
      cifradoAes256: true,
      tiempoTotalMs: s.tiempoTotalMs,
      cumpleSla3Min: s.cumpleSla3Min,
      pasos: s.pasos || [],
      creadoEn: s.creadoEn,
    };
  }
}
