import { AppError, TOPICS, blindIndex, type FraudeAlertaPayload, type NivelRiesgoFraude } from '@neolend/shared';
import { FraudeRepository } from '../repositories/fraude.repository';
import type { AlertaFraude, EstadoAlertaFraude } from '../entities/AlertaFraude.entity';
import { publishDomainEvent } from '../events/producers/event.producer';

export interface EvaluarFraudeInput {
  solicitudId: string;
  ci: string;
  vectorBiometrico: number[];
  dispositivoId: string;
}

export interface EvaluarFraudeResult {
  solicitudId: string;
  documentoHash: string;
  riesgo: NivelRiesgoFraude;
  bloqueado: boolean;
  similitudBiometrica: number;
  motivos: string[];
  alertaId: string | null;
  intentosDocumento10m: number;
  intentosDispositivo10m: number;
  procesamientoLocal: true;
  dataResidency: 'LOCAL_IN_COUNTRY';
  latenciaMs: number;
}

const VELOCITY_WINDOW_MINUTES = 10;
const BIOMETRIC_HIGH_THRESHOLD = 0.92;
const BIOMETRIC_MEDIUM_THRESHOLD = 0.80;

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Number((dot / denom).toFixed(4));
}

export class FraudeService {
  constructor(private readonly repo = new FraudeRepository()) { }

  async evaluar(input: EvaluarFraudeInput): Promise<EvaluarFraudeResult> {
    const start = Date.now();
    const ciHash = blindIndex(input.ci);

    await this.repo.registrarIntento({
      solicitudId: input.solicitudId,
      ciHash,
      dispositivoId: input.dispositivoId,
    });

    const [identidadesRobadas, velocidad] = await Promise.all([
      this.repo.listarIdentidadesRobadas(),
      this.repo.contarIntentosRecientes(ciHash, input.dispositivoId, VELOCITY_WINDOW_MINUTES),
    ]);

    const motivos: string[] = [];
    let maxSimilitud = 0;
    let exactDocumentMatch = false;

    for (const robada of identidadesRobadas) {
      if (robada.ciHash === ciHash) {
        exactDocumentMatch = true;
        motivos.push(`Documento coincide con registro local de identidad robada (${robada.fuente}): ${robada.motivo}`);
      }
      const sim = cosineSimilarity(input.vectorBiometrico, robada.vectorBiometrico);
      if (sim > maxSimilitud) {
        maxSimilitud = sim;
      }
    }

    if (maxSimilitud >= BIOMETRIC_HIGH_THRESHOLD) {
      motivos.push(
        `Alta similitud biometrica (${(maxSimilitud * 100).toFixed(1)}%) contra base local de identidades robadas`,
      );
    } else if (maxSimilitud >= BIOMETRIC_MEDIUM_THRESHOLD) {
      motivos.push(
        `Similitud biometrica sospechosa (${(maxSimilitud * 100).toFixed(1)}%) requiere revision de analista`,
      );
    }

    if (velocidad.porDocumento >= 5) {
      motivos.push(
        `Regla de velocidad critica: ${velocidad.porDocumento} solicitudes con el mismo documento en ${VELOCITY_WINDOW_MINUTES} min`,
      );
    } else if (velocidad.porDocumento >= 3) {
      motivos.push(
        `Regla de velocidad: ${velocidad.porDocumento} solicitudes con el mismo documento en ${VELOCITY_WINDOW_MINUTES} min`,
      );
    }

    if (velocidad.porDispositivo >= 6) {
      motivos.push(
        `Regla de velocidad critica: ${velocidad.porDispositivo} solicitudes desde el mismo dispositivo en ${VELOCITY_WINDOW_MINUTES} min`,
      );
    } else if (velocidad.porDispositivo >= 4) {
      motivos.push(
        `Regla de velocidad: ${velocidad.porDispositivo} solicitudes desde el mismo dispositivo en ${VELOCITY_WINDOW_MINUTES} min`,
      );
    }

    let riesgo: NivelRiesgoFraude = 'BAJO';
    if (
      exactDocumentMatch ||
      maxSimilitud >= BIOMETRIC_HIGH_THRESHOLD ||
      velocidad.porDocumento >= 5 ||
      velocidad.porDispositivo >= 6
    ) {
      riesgo = 'ALTO';
    } else if (
      maxSimilitud >= BIOMETRIC_MEDIUM_THRESHOLD ||
      velocidad.porDocumento >= 3 ||
      velocidad.porDispositivo >= 4
    ) {
      riesgo = 'MEDIO';
    }

    let alertaId: string | null = null;
    if (riesgo !== 'BAJO') {
      const alerta = await this.repo.crearAlerta({
        solicitudId: input.solicitudId,
        ciHash,
        ci: input.ci,
        dispositivoId: input.dispositivoId,
        riesgo,
        similitudBiometrica: maxSimilitud,
        motivos,
        estado: 'PENDIENTE',
      });
      alertaId = alerta.id;

      const payload: FraudeAlertaPayload = {
        alertaId: alerta.id,
        solicitudId: input.solicitudId,
        documentoHash: ciHash,
        riesgo,
        motivos,
        similitudBiometrica: maxSimilitud,
      };
      publishDomainEvent(TOPICS.FRAUDE_ALERTA, payload, {
        key: input.solicitudId,
        correlationId: input.solicitudId,
      }).catch((err) => {
        console.warn('[ms-fraude] Could not publish fraude.alerta event:', err);
      });
    }

    return {
      solicitudId: input.solicitudId,
      documentoHash: ciHash,
      riesgo,
      bloqueado: riesgo === 'ALTO',
      similitudBiometrica: maxSimilitud,
      motivos,
      alertaId,
      intentosDocumento10m: velocidad.porDocumento,
      intentosDispositivo10m: velocidad.porDispositivo,
      procesamientoLocal: true,
      dataResidency: 'LOCAL_IN_COUNTRY',
      latenciaMs: Date.now() - start,
    };
  }

  async listarAlertas(filtros?: {
    estado?: EstadoAlertaFraude;
    riesgo?: NivelRiesgoFraude;
  }): Promise<AlertaFraude[]> {
    return this.repo.listarAlertas(filtros);
  }

  async obtenerAlerta(id: string): Promise<AlertaFraude> {
    const alerta = await this.repo.obtenerAlertaPorId(id);
    if (!alerta) {
      throw new AppError('ALERTA_NOT_FOUND', `Fraud alert ${id} not found`, 404);
    }
    return alerta;
  }

  async resolverAlerta(
    id: string,
    decision: 'CONFIRMADA' | 'DESCARTADA',
    analistaId: string,
    comentario?: string,
  ): Promise<AlertaFraude> {
    const alerta = await this.obtenerAlerta(id);
    alerta.estado = decision;
    alerta.revisadoPor = analistaId;
    alerta.comentarioRevision = comentario || null;
    alerta.revisadoEn = new Date();
    return this.repo.actualizarAlerta(alerta);
  }

  async listarIdentidadesRobadas() {
    const items = await this.repo.listarIdentidadesRobadas();
    return items.map((item) => ({
      id: item.id,
      ciMasked: `****${item.ci.slice(-3)}`,
      ciHash: item.ciHash,
      motivo: item.motivo,
      fuente: item.fuente,
      dimensionesVector: item.vectorBiometrico.length,
      creadoEn: item.creadoEn,
    }));
  }

  async registrarIdentidadRobada(input: {
    ci: string;
    nombreReportado: string;
    vectorBiometrico: number[];
    motivo: string;
    fuente?: string;
  }) {
    return this.repo.crearIdentidadRobada({
      ciHash: blindIndex(input.ci),
      ci: input.ci,
      nombreReportado: input.nombreReportado,
      vectorBiometrico: input.vectorBiometrico,
      motivo: input.motivo,
      fuente: input.fuente || 'NEOLEND_ANALISTA_LOCAL',
    });
  }
}
