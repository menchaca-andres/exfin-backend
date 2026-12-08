import crypto from 'node:crypto';
import { AppError, TOPICS, sha256Hex, signEd25519, verifyEd25519, type CreditoAprobadoPayload, type CreditoRechazadoPayload, type EventEnvelope, type ScoringDecisionPayload } from '@neolend/shared';
import { AuditoriaRepository } from '../repositories/auditoria.repository';
import { getOrCreateSigningKey } from '../config/keyManager';
import type { RegistroAuditoria } from '../entities/RegistroAuditoria.entity';

export const GENESIS_HASH = '0'.repeat(64);
const RETENTION_YEARS = 10;

export interface AuditRecordInput {
  eventId: string;
  eventType: string;
  solicitudId: string;
  creditoId?: string | null;
  solicitanteId: string;
  documentoHash?: string | null;
  modeloVersion?: string | null;
  modeloSlot?: string | null;
  variablesEntrada: Record<string, unknown>;
  pesosModelo: Record<string, unknown>;
  shapValues: unknown[];
  puntaje?: number | null;
  probabilidadIncumplimiento?: number | null;
  decisionFinal: string;
  ocurridoEn?: string;
}

export interface ChainVerificationResult {
  valida: boolean;
  totalRegistros: number;
  ultimoHash: string;
  verificadoEn: string;
  primerRegistroAlterado: {
    id: string;
    secuencia: number;
    solicitudId: string;
    motivo: string;
  } | null;
}

export function buildCanonicalAuditPayload(record: {
  secuencia: number;
  eventId: string;
  eventType: string;
  solicitudId: string;
  creditoId: string | null;
  solicitanteId: string;
  documentoHash: string | null;
  modeloVersion: string | null;
  modeloSlot: string | null;
  variablesEntrada: Record<string, unknown>;
  pesosModelo: Record<string, unknown>;
  shapValues: unknown[];
  puntaje: number | null;
  probabilidadIncumplimiento: number | null;
  decisionFinal: string;
  prevHash: string;
  ocurridoEn: string;
}) {
  return {
    secuencia: record.secuencia,
    eventId: record.eventId,
    eventType: record.eventType,
    solicitudId: record.solicitudId,
    creditoId: record.creditoId,
    solicitanteId: record.solicitanteId,
    documentoHash: record.documentoHash,
    modeloVersion: record.modeloVersion,
    modeloSlot: record.modeloSlot,
    variablesEntrada: record.variablesEntrada,
    pesosModelo: record.pesosModelo,
    shapValues: record.shapValues,
    puntaje: record.puntaje,
    probabilidadIncumplimiento: record.probabilidadIncumplimiento,
    decisionFinal: record.decisionFinal,
    prevHash: record.prevHash,
    ocurridoEn: record.ocurridoEn,
  };
}

export function verifyAuditChain(
  registros: RegistroAuditoria[],
  publicKeyPem: string,
): ChainVerificationResult {
  let expectedPrevHash = GENESIS_HASH;
  let expectedSecuencia = 1;

  for (const reg of registros) {
    if (reg.secuencia !== expectedSecuencia) {
      return {
        valida: false,
        totalRegistros: registros.length,
        ultimoHash: expectedPrevHash,
        verificadoEn: new Date().toISOString(),
        primerRegistroAlterado: {
          id: reg.id,
          secuencia: reg.secuencia,
          solicitudId: reg.solicitudId,
          motivo: `Salto de secuencia detectado: se esperaba ${expectedSecuencia} y se encontro ${reg.secuencia}`,
        },
      };
    }

    if (reg.prevHash !== expectedPrevHash) {
      return {
        valida: false,
        totalRegistros: registros.length,
        ultimoHash: expectedPrevHash,
        verificadoEn: new Date().toISOString(),
        primerRegistroAlterado: {
          id: reg.id,
          secuencia: reg.secuencia,
          solicitudId: reg.solicitudId,
          motivo: 'prev_hash no coincide con el record_hash del registro anterior',
        },
      };
    }

    const canonical = buildCanonicalAuditPayload({
      secuencia: reg.secuencia,
      eventId: reg.eventId,
      eventType: reg.eventType,
      solicitudId: reg.solicitudId,
      creditoId: reg.creditoId,
      solicitanteId: reg.solicitanteId,
      documentoHash: reg.documentoHash,
      modeloVersion: reg.modeloVersion,
      modeloSlot: reg.modeloSlot,
      variablesEntrada: reg.variablesEntrada,
      pesosModelo: reg.pesosModelo,
      shapValues: reg.shapValues,
      puntaje: reg.puntaje,
      probabilidadIncumplimiento: reg.probabilidadIncumplimiento,
      decisionFinal: reg.decisionFinal,
      prevHash: reg.prevHash,
      ocurridoEn: reg.ocurridoEn,
    });

    const recomputedHash = sha256Hex(canonical);
    if (recomputedHash !== reg.recordHash) {
      return {
        valida: false,
        totalRegistros: registros.length,
        ultimoHash: expectedPrevHash,
        verificadoEn: new Date().toISOString(),
        primerRegistroAlterado: {
          id: reg.id,
          secuencia: reg.secuencia,
          solicitudId: reg.solicitudId,
          motivo: 'record_hash alterado: los datos almacenados no coinciden con el hash original',
        },
      };
    }

    const signatureValid = verifyEd25519(recomputedHash, reg.firmaEd25519, publicKeyPem);
    if (!signatureValid) {
      return {
        valida: false,
        totalRegistros: registros.length,
        ultimoHash: expectedPrevHash,
        verificadoEn: new Date().toISOString(),
        primerRegistroAlterado: {
          id: reg.id,
          secuencia: reg.secuencia,
          solicitudId: reg.solicitudId,
          motivo: 'Firma digital Ed25519 invalida',
        },
      };
    }

    expectedPrevHash = reg.recordHash;
    expectedSecuencia++;
  }

  return {
    valida: true,
    totalRegistros: registros.length,
    ultimoHash: expectedPrevHash,
    verificadoEn: new Date().toISOString(),
    primerRegistroAlterado: null,
  };
}

export class AuditoriaService {
  constructor(private readonly repo = new AuditoriaRepository()) { }

  async obtenerClavePublica() {
    const key = await getOrCreateSigningKey();
    return {
      algoritmo: key.algoritmo,
      fingerprint: key.fingerprint,
      publicKeyPem: key.publicKeyPem,
      politicaRetencionAnios: RETENTION_YEARS,
      modoTabla: 'APPEND_ONLY_SELECT_INSERT',
    };
  }

  async registrarDecision(
    input: AuditRecordInput,
  ): Promise<{ registro: RegistroAuditoria; duplicado: boolean }> {
    const key = await getOrCreateSigningKey();
    const ocurridoEn = input.ocurridoEn || new Date().toISOString();
    const periodoMes = ocurridoEn.slice(0, 7);
    const retencionHasta = new Date(ocurridoEn);
    retencionHasta.setUTCFullYear(retencionHasta.getUTCFullYear() + RETENTION_YEARS);

    return this.repo.insertarEncadenado((ultimo) => {
      const secuencia = ultimo ? ultimo.secuencia + 1 : 1;
      const prevHash = ultimo ? ultimo.recordHash : GENESIS_HASH;

      const canonical = buildCanonicalAuditPayload({
        secuencia,
        eventId: input.eventId,
        eventType: input.eventType,
        solicitudId: input.solicitudId,
        creditoId: input.creditoId ?? null,
        solicitanteId: input.solicitanteId,
        documentoHash: input.documentoHash ?? null,
        modeloVersion: input.modeloVersion ?? null,
        modeloSlot: input.modeloSlot ?? null,
        variablesEntrada: input.variablesEntrada,
        pesosModelo: input.pesosModelo,
        shapValues: input.shapValues,
        puntaje: input.puntaje ?? null,
        probabilidadIncumplimiento: input.probabilidadIncumplimiento ?? null,
        decisionFinal: input.decisionFinal,
        prevHash,
        ocurridoEn,
      });

      const recordHash = sha256Hex(canonical);
      const firmaEd25519 = signEd25519(recordHash, key.privateKeyPem);

      return {
        secuencia,
        eventId: input.eventId,
        eventType: input.eventType,
        solicitudId: input.solicitudId,
        creditoId: input.creditoId ?? null,
        solicitanteId: input.solicitanteId,
        documentoHash: input.documentoHash ?? null,
        modeloVersion: input.modeloVersion ?? null,
        modeloSlot: input.modeloSlot ?? null,
        variablesEntrada: input.variablesEntrada,
        pesosModelo: input.pesosModelo,
        shapValues: input.shapValues,
        puntaje: input.puntaje ?? null,
        probabilidadIncumplimiento: input.probabilidadIncumplimiento ?? null,
        decisionFinal: input.decisionFinal,
        prevHash,
        recordHash,
        firmaEd25519,
        publicKeyFingerprint: key.fingerprint,
        periodoMes,
        ocurridoEn,
        retencionHasta,
      };
    });
  }

  async procesarEventoKafka(envelope: EventEnvelope<unknown>): Promise<void> {
    if (envelope.eventType === TOPICS.SCORING_DECISION) {
      const p = envelope.payload as ScoringDecisionPayload;
      await this.registrarDecision({
        eventId: envelope.eventId,
        eventType: envelope.eventType,
        solicitudId: p.solicitudId,
        solicitanteId: p.solicitanteId,
        documentoHash: p.documentoHash,
        modeloVersion: p.modeloVersion,
        modeloSlot: p.modeloSlot,
        variablesEntrada: p.variablesEntrada || {},
        pesosModelo: p.pesosModelo || {},
        shapValues: p.shapValues || [],
        puntaje: p.puntaje,
        probabilidadIncumplimiento: p.probabilidadIncumplimiento,
        decisionFinal: p.resultado,
        ocurridoEn: envelope.occurredAt,
      });
      return;
    }

    if (envelope.eventType === TOPICS.CREDITO_APROBADO) {
      const p = envelope.payload as CreditoAprobadoPayload;
      await this.registrarDecision({
        eventId: envelope.eventId,
        eventType: envelope.eventType,
        solicitudId: p.solicitudId,
        creditoId: p.creditoId,
        solicitanteId: p.solicitanteId,
        variablesEntrada: {
          montoUsd: p.montoUsd,
          plazoMeses: p.plazoMeses,
          tasaAnualBase: p.tasaAnualBase,
          bonificacionTasa: p.bonificacionTasa,
          tasaAnualFinal: p.tasaAnualFinal,
          aprobacionAutomatica: p.aprobacionAutomatica,
          fondoId: p.fondoId,
        },
        pesosModelo: {},
        shapValues: [],
        puntaje: p.puntajeScore,
        decisionFinal: p.aprobacionAutomatica
          ? 'CREDITO_APROBADO_AUTOMATICO'
          : 'CREDITO_APROBADO_MANUAL',
        ocurridoEn: envelope.occurredAt,
      });
      return;
    }

    if (envelope.eventType === TOPICS.CREDITO_RECHAZADO) {
      const p = envelope.payload as CreditoRechazadoPayload;
      await this.registrarDecision({
        eventId: envelope.eventId,
        eventType: envelope.eventType,
        solicitudId: p.solicitudId,
        creditoId: p.creditoId,
        solicitanteId: p.solicitanteId,
        variablesEntrada: { motivo: p.motivo, revisadoPor: p.revisadoPor ?? 'SISTEMA' },
        pesosModelo: {},
        shapValues: [],
        decisionFinal: 'CREDITO_RECHAZADO',
        ocurridoEn: envelope.occurredAt,
      });
    }
  }

  async listarRegistros(mes?: string): Promise<RegistroAuditoria[]> {
    return this.repo.listarOrdenados(mes);
  }

  async obtenerRegistro(id: string): Promise<RegistroAuditoria> {
    const registro = await this.repo.obtenerPorId(id);
    if (!registro) {
      throw new AppError('AUDIT_RECORD_NOT_FOUND', `Audit record ${id} not found`, 404);
    }
    return registro;
  }

  async verificarCadena(): Promise<ChainVerificationResult> {
    const [key, registros] = await Promise.all([
      getOrCreateSigningKey(),
      this.repo.listarTodosParaVerificacion(),
    ]);
    return verifyAuditChain(registros, key.publicKeyPem);
  }

  async exportarReporteMensual(mes: string) {
    const [key, registros, verificacion] = await Promise.all([
      getOrCreateSigningKey(),
      this.repo.listarOrdenados(mes),
      this.verificarCadena(),
    ]);

    const reporteContenido = {
      entidad: 'NeoLend Financial Corp.',
      destinatario: 'Superintendencia de Bancos',
      periodoMes: mes,
      generadoEn: new Date().toISOString(),
      reporteId: crypto.randomUUID(),
      totalRegistrosPeriodo: registros.length,
      integridadCadenaGlobal: verificacion,
      clavePublicaFingerprint: key.fingerprint,
      registros: registros.map((r) => ({
        secuencia: r.secuencia,
        eventId: r.eventId,
        eventType: r.eventType,
        solicitudId: r.solicitudId,
        creditoId: r.creditoId,
        modeloVersion: r.modeloVersion,
        modeloSlot: r.modeloSlot,
        puntaje: r.puntaje,
        decisionFinal: r.decisionFinal,
        variablesEntrada: r.variablesEntrada,
        pesosModelo: r.pesosModelo,
        shapValues: r.shapValues,
        prevHash: r.prevHash,
        recordHash: r.recordHash,
        firmaEd25519: r.firmaEd25519,
        ocurridoEn: r.ocurridoEn,
        retencionHasta: r.retencionHasta,
      })),
    };

    const reporteHash = sha256Hex(reporteContenido);
    const firmaReporteEd25519 = signEd25519(reporteHash, key.privateKeyPem);

    return {
      ...reporteContenido,
      reporteHash,
      firmaReporteEd25519,
      publicKeyPem: key.publicKeyPem,
    };
  }
}
