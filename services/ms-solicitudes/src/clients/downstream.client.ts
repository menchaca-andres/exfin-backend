import { AUTH_HEADERS, type CanalDesembolso, type MetadataDemografica, type NivelRiesgoFraude, type UserContext } from '@neolend/shared';

export interface OcrResponse {
  ci: string;
  nombre: string;
  fechaNacimiento: string;
  sexo?: string;
  zona?: string;
  vectorBiometrico: number[];
  fuente: 'SIMULADOR_OCR_LOCAL' | 'LOCAL_IN_COUNTRY_FALLBACK';
}

export interface FraudeEvalResponse {
  solicitudId: string;
  documentoHash: string;
  riesgo: NivelRiesgoFraude;
  bloqueado: boolean;
  similitudBiometrica: number;
  motivos: string[];
  alertaId: string | null;
  procesamientoLocal: boolean;
  latenciaMs: number;
}

export interface ScoringEvalResponse {
  puntaje: number;
  probabilidadIncumplimiento?: number;
  resultado?: 'APROBADO' | 'REVISION_MANUAL' | 'RECHAZADO';
  modeloVersion?: string;
  modeloSlot?: 'BLUE' | 'GREEN';
  shapValues?: unknown[];
  buroEstado?: string;
  latenciaMs?: number;
  [key: string]: unknown;
}

export interface CreditoCommandResponse {
  creditoId?: string;
  id?: string;
  estado?: string;
  aprobacionAutomatica?: boolean;
  tasaAnualFinal?: number;
  [key: string]: unknown;
}

const LOCAL_OCR_PROFILES: Array<Omit<OcrResponse, 'fuente'> & { key: string }> = [
  {
    key: 'buen_pagador',
    ci: '6012345',
    nombre: 'Maria Quispe Mamani',
    fechaNacimiento: '1993-05-14',
    sexo: 'F',
    zona: 'La Paz - Zona Sur',
    vectorBiometrico: [0.12, 0.85, 0.33, 0.71, 0.44, 0.62, 0.19, 0.91],
  },
  {
    key: 'sin_historial',
    ci: '7045678',
    nombre: 'Diego Vargas Flores',
    fechaNacimiento: '1999-11-22',
    sexo: 'M',
    zona: 'Santa Cruz - Plan 3000',
    vectorBiometrico: [0.24, 0.41, 0.77, 0.15, 0.68, 0.53, 0.82, 0.29],
  },
  {
    key: 'moroso',
    ci: '8098765',
    nombre: 'Roberto Choque Nina',
    fechaNacimiento: '1986-02-09',
    sexo: 'M',
    zona: 'Cochabamba - Cercado',
    vectorBiometrico: [0.61, 0.22, 0.48, 0.89, 0.13, 0.74, 0.36, 0.51],
  },
  {
    key: 'identidad_robada',
    ci: '9011223',
    nombre: 'Identidad Comprometida Test',
    fechaNacimiento: '1990-08-30',
    sexo: 'F',
    zona: 'El Alto - Distrito 1',
    vectorBiometrico: [0.99, 0.01, 0.98, 0.02, 0.97, 0.03, 0.96, 0.04],
  },
  {
    key: 'monto_alto',
    ci: '5033445',
    nombre: 'Valeria Mendoza Ortiz',
    fechaNacimiento: '1988-07-18',
    sexo: 'F',
    zona: 'Santa Cruz - Equipetrol',
    vectorBiometrico: [0.45, 0.67, 0.21, 0.58, 0.79, 0.34, 0.63, 0.48],
  },
];

function buildHeaders(user?: UserContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (user) {
    headers[AUTH_HEADERS.USER_ID] = user.userId;
    headers[AUTH_HEADERS.USER_ROL] = user.rol;
    if (user.email) headers[AUTH_HEADERS.USER_EMAIL] = user.email;
    if (user.fondoId) headers[AUTH_HEADERS.FONDO_ID] = user.fondoId;
  }
  return headers;
}

async function postJson<T>(
  url: string,
  body: unknown,
  user: UserContext | undefined,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: buildHeaders(user),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    const parsed = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = typeof parsed?.message === 'string' ? parsed.message : `Downstream HTTP ${res.status}`;
      throw new Error(msg);
    }
    return parsed as T;
  } finally {
    clearTimeout(timer);
  }
}

export class DownstreamClient {
  private readonly simuladoresUrl =
    process.env.SIMULADORES_URL || 'http://localhost:3010';
  private readonly fraudeUrl = process.env.FRAUDE_URL || 'http://localhost:3007';
  private readonly scoringUrl = process.env.SCORING_URL || 'http://localhost:3002';
  private readonly creditosUrl = process.env.CREDITOS_URL || 'http://localhost:3003';

  async ejecutarOcrLocal(params: {
    imagenBase64: string;
    nombreArchivo: string;
    perfilDemo?: string;
    user?: UserContext;
  }): Promise<OcrResponse> {
    try {
      const remote = await postJson<Omit<OcrResponse, 'fuente'>>(
        `${this.simuladoresUrl}/ocr`,
        {
          imagenBase64: params.imagenBase64,
          nombreArchivo: params.nombreArchivo,
          perfilDemo: params.perfilDemo,
        },
        params.user,
        5000,
      );
      if (remote.ci && Array.isArray(remote.vectorBiometrico)) {
        return { ...remote, fuente: 'SIMULADOR_OCR_LOCAL' };
      }
    } catch {

    }

    const hint = `${params.perfilDemo || ''} ${params.nombreArchivo}`.toLowerCase();
    const matched = LOCAL_OCR_PROFILES.find((p) => hint.includes(p.key) || hint.includes(p.ci)) || LOCAL_OCR_PROFILES[0];

    return {
      ci: matched.ci,
      nombre: matched.nombre,
      fechaNacimiento: matched.fechaNacimiento,
      sexo: matched.sexo,
      zona: matched.zona,
      vectorBiometrico: matched.vectorBiometrico,
      fuente: 'LOCAL_IN_COUNTRY_FALLBACK',
    };
  }

  async evaluarFraude(params: {
    solicitudId: string;
    ci: string;
    vectorBiometrico: number[];
    dispositivoId: string;
    user?: UserContext;
  }): Promise<FraudeEvalResponse> {
    return postJson<FraudeEvalResponse>(
      `${this.fraudeUrl}/evaluar`,
      {
        solicitudId: params.solicitudId,
        ci: params.ci,
        vectorBiometrico: params.vectorBiometrico,
        dispositivoId: params.dispositivoId,
      },
      params.user,
      5000,
    );
  }

  async solicitarScoring(params: {
    solicitudId: string;
    solicitanteId: string;
    ci: string;
    montoUsd: number;
    plazoMeses: number;
    metadataDemografica?: MetadataDemografica;
    user?: UserContext;
  }): Promise<ScoringEvalResponse> {
    const endpoint = process.env.SCORING_EVAL_PATH || '/evaluar';
    return postJson<ScoringEvalResponse>(
      `${this.scoringUrl}${endpoint}`,
      {
        solicitudId: params.solicitudId,
        solicitanteId: params.solicitanteId,
        ci: params.ci,
        montoUsd: params.montoUsd,
        plazoMeses: params.plazoMeses,
        metadataDemografica: params.metadataDemografica,
      },
      params.user,
      65000,
    );
  }

  async enviarComandoCredito(params: {
    solicitudId: string;
    solicitanteId: string;
    ci: string;
    montoUsd: number;
    plazoMeses: number;
    canalDesembolso: CanalDesembolso;
    cuentaDestino: string;
    fraudeRiesgo: NivelRiesgoFraude;
    fraudeAlertaId: string | null;
    scoring: ScoringEvalResponse;
    iniciadoEnMs: number;
    user?: UserContext;
  }): Promise<CreditoCommandResponse> {
    const endpoint = process.env.CREDITOS_COMMAND_PATH || '/evaluar';
    if (!params.scoring.resultado) throw new Error('Scoring no devolvió un resultado de evaluación');
    const response = await postJson<CreditoCommandResponse & { credito?: CreditoCommandResponse }>(
      `${this.creditosUrl}${endpoint}`,
      {
        solicitudId: params.solicitudId,
        solicitanteId: params.solicitanteId,
        documentoSolicitante: params.ci,
        montoUsd: params.montoUsd,
        plazoMeses: params.plazoMeses,
        canalDesembolso: params.canalDesembolso,
        cuentaDestino: params.cuentaDestino,
        alertaFraude: { riesgo: params.fraudeRiesgo, alertaId: params.fraudeAlertaId ?? undefined },
        puntajeScore: params.scoring.puntaje,
        resultadoScoring: params.scoring.resultado,
        probabilidadIncumplimiento: params.scoring.probabilidadIncumplimiento,
        buroEstado: params.scoring.buroEstado,
        modeloVersion: params.scoring.modeloVersion,
        shapValues: params.scoring.shapValues,
        solicitudIniciadaEn: new Date(params.iniciadoEnMs).toISOString(),
      },
      params.user,
      15000,
    );
    return response.credito ?? response;
  }
}
