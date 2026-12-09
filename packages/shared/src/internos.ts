import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors';
import type {
  CanalDesembolso,
  EstadoBuro,
  NivelRiesgoFraude,
  ResultadoScoring,
  ShapContribution,
} from './events/types';

/**
 * Llamadas síncronas entre servicios: siempre a rutas /internal/*, con la cabecera X-Internal-Key.
 * El gateway NO expone /internal/*: solo se llaman dentro de la red del compose.
 */

export const INTERNAL_KEY_HEADER = 'x-internal-key';

function claveInterna(): string {
  return process.env.INTERNAL_API_KEY || 'neolend-internal-dev-key';
}

/** Middleware para montar en el router /internal de cada servicio. */
export function requireInternalKey(req: Request, _res: Response, next: NextFunction): void {
  if (req.header(INTERNAL_KEY_HEADER) !== claveInterna()) {
    next(new AppError('FORBIDDEN_INTERNAL', 'Llamada interna sin X-Internal-Key válida', 403));
    return;
  }
  next();
}

/**
 * Cliente para llamar a otro servicio. Lanza AppError con el { code, message, details } del destino.
 * Ej.: await llamarInterno<EvaluarFraudeRespuesta>(`${process.env.FRAUDE_URL}/internal/fraude/evaluar`, { body });
 */
export async function llamarInterno<T>(
  url: string,
  opciones: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const metodo = opciones.method ?? (opciones.body === undefined ? 'GET' : 'POST');
  let respuesta: globalThis.Response;
  try {
    respuesta = await fetch(url, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: claveInterna(),
      },
      body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body),
      signal: AbortSignal.timeout(opciones.timeoutMs ?? 70_000),
    });
  } catch (err) {
    throw new AppError('INTERNAL_CALL_FAILED', `No se pudo llamar a ${url}`, 502, {
      causa: err instanceof Error ? err.message : String(err),
    });
  }
  const texto = await respuesta.text();
  const datos = texto ? JSON.parse(texto) : null;
  if (!respuesta.ok) {
    throw new AppError(
      datos?.code ?? 'INTERNAL_CALL_FAILED',
      datos?.message ?? `Error ${respuesta.status} en ${url}`,
      respuesta.status >= 500 ? 502 : respuesta.status,
      datos?.details ?? null,
    );
  }
  return datos as T;
}

// ==================== ms-solicitudes → ms-fraude ====================
// POST /internal/fraude/evaluar
export interface EvaluarFraudeSolicitud {
  solicitudId: string;
  solicitanteId: string;
  documentoHash: string;
  vectorBiometrico: number[];
  dispositivoId: string;
}
export interface EvaluarFraudeRespuesta {
  riesgo: NivelRiesgoFraude;
  motivos: string[];
}

// ==================== ms-solicitudes → ms-scoring ====================
// POST /internal/scoring/evaluar
export interface EvaluarScoringSolicitud {
  solicitudId: string;
  solicitanteId: string;
  /** Documento en claro: viaja solo por la red interna, nunca por eventos. */
  documento: string;
  monto: number;
  plazoMeses: number;
  /** Solo para el reporte de sesgo; el modelo no los usa. */
  metadataDemografica?: { sexo?: string; edad?: number; zona?: string };
}
export interface EvaluarScoringRespuesta {
  evaluacionId: string;
  puntaje: number;
  probabilidadIncumplimiento: number;
  decision: ResultadoScoring;
  shap: ShapContribution[];
  modeloVersion: string;
  fuentes: { buro: EstadoBuro };
}

// ==================== ms-solicitudes → ms-creditos ====================
// POST /internal/creditos/comandos/solicitar
export interface SolicitarCreditoComando {
  solicitudId: string;
  solicitanteId: string;
  monto: number;
  plazoMeses: number;
  canalDesembolso: CanalDesembolso;
  /** Cuenta, billetera o celular de destino. ms-creditos lo guarda cifrado. */
  destino: string;
  evaluacion: EvaluarScoringRespuesta;
  riesgoFraude: EvaluarFraudeRespuesta;
  /** Momento en que empezó la solicitud, para medir los 90 s de aprobación automática. */
  solicitudIniciadaEn: string;
}
export interface SolicitarCreditoRespuesta {
  creditoId: string;
  estado: 'APROBADO' | 'EN_REVISION' | 'RECHAZADO';
}

// ==================== ms-scoring → ms-educacion ====================
// GET /internal/educacion/:solicitanteId/nivel
export interface NivelEducacionRespuesta {
  nivel: number;
  bonificacionTasaPct: number;
}
