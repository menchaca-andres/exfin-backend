import crypto from 'node:crypto';
import type { CanalDesembolso } from '@neolend/shared';

export interface ChannelDispatchRequest {
  referenciaUnica: string;
  creditoId: string;
  montoUsd: number;
  cuentaDestino: string;
  solicitanteId: string;
}

export interface ChannelDispatchResult {
  exitoso: boolean;
  codigoRespuesta: string;
  proveedorReferencia?: string;
  codigoRetiro?: string;
  codigoVenceEn?: Date;
  mensajeError?: string;
  origen: 'SIMULADOR_HTTP' | 'FALLBACK_LOCAL';
}

export interface ChannelAdapter {
  readonly canal: CanalDesembolso;
  ejecutar(req: ChannelDispatchRequest): Promise<ChannelDispatchResult>;
}

const CORRESPONSAL_EXPIRY_HOURS = 72;

export function generarCodigoRetiro(): { codigoRetiro: string; codigoVenceEn: Date } {
  const bytes = crypto.randomBytes(4).toString('hex').toUpperCase();
  const codigoRetiro = `NL-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
  const codigoVenceEn = new Date(Date.now() + CORRESPONSAL_EXPIRY_HOURS * 60 * 60 * 1000);
  return { codigoRetiro, codigoVenceEn };
}

abstract class BaseSimuladorChannelAdapter implements ChannelAdapter {
  abstract readonly canal: CanalDesembolso;
  protected abstract readonly simulatorSlug: string;
  protected abstract readonly refPrefix: string;

  async ejecutar(req: ChannelDispatchRequest): Promise<ChannelDispatchResult> {
    const simuladoresUrl = process.env.SIMULADORES_URL || 'http://localhost:3010';
    const endpoint = `${simuladoresUrl.replace(/\/$/, '')}/desembolso/${this.simulatorSlug}`;

    // 1. Try external simulator service (HU-02)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenciaUnica: req.referenciaUnica,
          creditoId: req.creditoId,
          montoUsd: req.montoUsd,
          cuentaDestino: req.cuentaDestino,
          cuenta: req.cuentaDestino,
          solicitanteId: req.solicitanteId,
          canal: this.canal,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      // If HU-02 endpoint is not mounted yet (404), fall back cleanly to deterministic local simulation
      if (response.status !== 404) {
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (response.ok && data.exitoso !== false && data.status !== 'FAILED') {
          const fallbackCorresponsal =
            this.canal === 'CORRESPONSAL' && !data.codigoRetiro
              ? generarCodigoRetiro()
              : null;

          return {
            exitoso: true,
            codigoRespuesta: String(data.codigoRespuesta || 'HTTP_200_OK'),
            proveedorReferencia: String(
              data.proveedorReferencia ||
                data.referencia ||
                `${this.refPrefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            ),
            codigoRetiro:
              (data.codigoRetiro as string | undefined) ?? fallbackCorresponsal?.codigoRetiro,
            codigoVenceEn: data.codigoVenceEn
              ? new Date(String(data.codigoVenceEn))
              : fallbackCorresponsal?.codigoVenceEn,
            origen: 'SIMULADOR_HTTP',
          };
        }

        return {
          exitoso: false,
          codigoRespuesta: String(data.code || `HTTP_${response.status}`),
          mensajeError: String(
            data.message ||
              data.motivo ||
              `El canal ${this.canal} rechazó la transferencia (HTTP ${response.status})`,
          ),
          origen: 'SIMULADOR_HTTP',
        };
      }
    } catch {
      // Simulator unreachable or timed out; fall through to deterministic fallback rule
    }

    // 2. Deterministic fallback matching HU-02 CA-05 contract:
    // Any destination account ending in "999" ALWAYS fails
    if (req.cuentaDestino.trim().endsWith('999')) {
      return {
        exitoso: false,
        codigoRespuesta: 'ACCOUNT_REJECTED_999',
        mensajeError: `Canal ${this.canal}: cuenta destino terminada en 999 rechazada por el proveedor`,
        origen: 'FALLBACK_LOCAL',
      };
    }

    const proveedorReferencia = `${this.refPrefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    if (this.canal === 'CORRESPONSAL') {
      const { codigoRetiro, codigoVenceEn } = generarCodigoRetiro();
      return {
        exitoso: true,
        codigoRespuesta: 'CORRESPONSAL_CODE_ISSUED',
        proveedorReferencia,
        codigoRetiro,
        codigoVenceEn,
        origen: 'FALLBACK_LOCAL',
      };
    }

    return {
      exitoso: true,
      codigoRespuesta: `${this.canal}_TRANSFER_OK`,
      proveedorReferencia,
      origen: 'FALLBACK_LOCAL',
    };
  }
}

export class BilleteraAdapter extends BaseSimuladorChannelAdapter {
  readonly canal: CanalDesembolso = 'BILLETERA';
  protected readonly simulatorSlug = 'billetera';
  protected readonly refPrefix = 'WLT';
}

export class BancoAdapter extends BaseSimuladorChannelAdapter {
  readonly canal: CanalDesembolso = 'BANCO';
  protected readonly simulatorSlug = 'banco';
  protected readonly refPrefix = 'BNK';
}

export class CorresponsalAdapter extends BaseSimuladorChannelAdapter {
  readonly canal: CanalDesembolso = 'CORRESPONSAL';
  protected readonly simulatorSlug = 'corresponsal';
  protected readonly refPrefix = 'COR';
}

const ADAPTERS: Record<CanalDesembolso, ChannelAdapter> = {
  BILLETERA: new BilleteraAdapter(),
  BANCO: new BancoAdapter(),
  CORRESPONSAL: new CorresponsalAdapter(),
};

export function getChannelAdapter(canal: CanalDesembolso): ChannelAdapter {
  return ADAPTERS[canal];
}

export function getCanalesAlternativos(canalActual: CanalDesembolso): CanalDesembolso[] {
  const todos: CanalDesembolso[] = ['BILLETERA', 'BANCO', 'CORRESPONSAL'];
  return todos.filter((c) => c !== canalActual);
}
