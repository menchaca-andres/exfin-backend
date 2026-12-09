import type { Response } from 'express';
import type {
  CobranzaCuotaVencidaPayload,
  CobranzaPagoRegistradoPayload,
  CreditoAprobadoPayload,
  CreditoDesembolsadoPayload,
} from '@neolend/shared';
import type { SegmentoRiesgo } from '../entities/CarteraInversion.entity';
import type { InversionistasRepository } from '../repositories/inversionistas.repository';

export class InversionistasService {
  private sseClients = new Set<Response>();
  private eventosProcesados = 0;
  private ultimaActualizacion = new Date().toISOString();

  constructor(private readonly repo: InversionistasRepository) {}

  registerSseClient(res: Response): void {
    this.sseClients.add(res);
    res.on('close', () => {
      this.sseClients.delete(res);
    });
  }

  private broadcastUpdate(eventoTipo: string, creditoId: string): void {
    this.eventosProcesados += 1;
    this.ultimaActualizacion = new Date().toISOString();
    const payload = JSON.stringify({
      eventoTipo,
      creditoId,
      eventosProcesados: this.eventosProcesados,
      ultimaActualizacion: this.ultimaActualizacion,
    });
    for (const client of this.sseClients) {
      client.write(`event: cartera_actualizada\ndata: ${payload}\n\n`);
    }
  }

  private clasificarSegmento(puntaje: number): SegmentoRiesgo {
    if (puntaje >= 720) return 'A_BAJO';
    if (puntaje >= 620) return 'B_MEDIO';
    return 'C_ALTERNATIVO';
  }

  async onCreditoAprobado(payload: CreditoAprobadoPayload): Promise<void> {
    await this.repo.upsertCredito({
      creditoId: payload.creditoId,
      fondoId: payload.fondoId || 'FONDO-ANDES-01',
      nombreFondo:
        payload.fondoId === 'FONDO-ALTIPLANO-02'
          ? 'Fondo Inclusión Altiplano II'
          : 'Fondo Institucional Andes I',
      segmento: this.clasificarSegmento(payload.puntajeScore),
      montoCapitalUsd: Number(payload.montoUsd),
      saldoVigenteUsd: Number(payload.montoUsd),
      tasaAnual: Number(payload.tasaAnualFinal),
      plazoMeses: payload.plazoMeses,
      estado: 'APROBADO',
      diasMora: 0,
    });
    this.broadcastUpdate('credito.aprobado', payload.creditoId);
  }

  async onCreditoDesembolsado(payload: CreditoDesembolsadoPayload): Promise<void> {
    await this.repo.upsertCredito({
      creditoId: payload.creditoId,
      fondoId: payload.fondoId || 'FONDO-ANDES-01',
      montoCapitalUsd: Number(payload.montoUsd),
      saldoVigenteUsd: Number(payload.montoUsd),
      tasaAnual: Number(payload.tasaAnualFinal),
      plazoMeses: payload.plazoMeses,
      estado: 'DESEMBOLSADO',
    });
    this.broadcastUpdate('credito.desembolsado', payload.creditoId);
  }

  async onPagoRegistrado(payload: CobranzaPagoRegistradoPayload): Promise<void> {
    const actual = await this.repo.findByCreditoId(payload.creditoId);
    const cobradoPrevio = actual ? Number(actual.ingresosCobradosUsd) : 0;
    const nuevoSaldo = Number(payload.saldoRestanteUsd);
    await this.repo.upsertCredito({
      creditoId: payload.creditoId,
      saldoVigenteUsd: nuevoSaldo,
      ingresosCobradosUsd: Number((cobradoPrevio + Number(payload.montoPagadoUsd)).toFixed(2)),
      estado: nuevoSaldo <= 0 ? 'CANCELADO' : 'AL_DIA',
      diasMora: 0,
    });
    this.broadcastUpdate('cobranza.pago_registrado', payload.creditoId);
  }

  async onCuotaVencida(payload: CobranzaCuotaVencidaPayload): Promise<void> {
    await this.repo.upsertCredito({
      creditoId: payload.creditoId,
      estado: 'EN_MORA',
      diasMora: payload.diasMora,
    });
    this.broadcastUpdate('cobranza.cuota_vencida', payload.creditoId);
  }

  async obtenerPortal(fondoId?: string) {
    const items = await this.repo.findAllByFondo(fondoId);

    const capitalTotal = items.reduce((acc, c) => acc + Number(c.montoCapitalUsd), 0);
    const saldoVigente = items.reduce((acc, c) => acc + Number(c.saldoVigenteUsd), 0);
    const capitalEnMora = items
      .filter((c) => c.estado === 'EN_MORA')
      .reduce((acc, c) => acc + Number(c.saldoVigenteUsd), 0);

    // TIR ponderada neta de pérdida esperada por mora
    const tasaPonderada =
      capitalTotal > 0
        ? items.reduce((acc, c) => acc + Number(c.tasaAnual) * Number(c.montoCapitalUsd), 0) /
          capitalTotal
        : 0;
    const tasaMorosidad = saldoVigente > 0 ? (capitalEnMora / saldoVigente) * 100 : 0;
    const tirNetaAnual = Number(Math.max(0, tasaPonderada - tasaMorosidad * 0.35).toFixed(2));

    // Exposición al riesgo (capital en riesgo ponderado por segmento)
    const pesosRiesgo: Record<SegmentoRiesgo, number> = {
      A_BAJO: 0.08,
      B_MEDIO: 0.18,
      C_ALTERNATIVO: 0.32,
    };
    const exposicionRiesgoUsd = Number(
      items
        .reduce(
          (acc, c) => acc + Number(c.saldoVigenteUsd) * (pesosRiesgo[c.segmento] ?? 0.2),
          0,
        )
        .toFixed(2),
    );

    // Morosidad por segmento
    const segmentos: SegmentoRiesgo[] = ['A_BAJO', 'B_MEDIO', 'C_ALTERNATIVO'];
    const morosidadPorSegmento = segmentos.map((seg) => {
      const sub = items.filter((c) => c.segmento === seg);
      const saldoSeg = sub.reduce((a, c) => a + Number(c.saldoVigenteUsd), 0);
      const moraSeg = sub
        .filter((c) => c.estado === 'EN_MORA')
        .reduce((a, c) => a + Number(c.saldoVigenteUsd), 0);
      return {
        segmento: seg,
        creditos: sub.length,
        saldoVigenteUsd: Number(saldoSeg.toFixed(2)),
        capitalMoraUsd: Number(moraSeg.toFixed(2)),
        porcentajeMora: saldoSeg > 0 ? Number(((moraSeg / saldoSeg) * 100).toFixed(2)) : 0,
      };
    });

    // Flujo de caja proyectado a 12 meses
    const flujoProyectado12M = Array.from({ length: 12 }, (_, idx) => {
      const mes = idx + 1;
      const recuperacionMensual = items.reduce((acc, c) => {
        if (mes > c.plazoMeses || c.estado === 'CANCELADO') return acc;
        const factorMora = c.estado === 'EN_MORA' ? 0.65 : 1;
        const cuotaEstimada =
          (Number(c.saldoVigenteUsd) * (1 + Number(c.tasaAnual) / 100 / 12)) /
          Math.max(1, c.plazoMeses);
        return acc + cuotaEstimada * factorMora;
      }, 0);

      return {
        mes: `Mes +${mes}`,
        ingresoProyectadoUsd: Number(recuperacionMensual.toFixed(2)),
      };
    });

    return {
      fondoFiltrado: fondoId || 'FONDO-ANDES-01',
      eventosProcesados: this.eventosProcesados,
      ultimaActualizacion: this.ultimaActualizacion,
      kpis: {
        tirAnualPct: tirNetaAnual,
        morosidadPct: Number(tasaMorosidad.toFixed(2)),
        capitalDesembolsadoUsd: Number(capitalTotal.toFixed(2)),
        saldoVigenteUsd: Number(saldoVigente.toFixed(2)),
        exposicionRiesgoUsd,
      },
      morosidadPorSegmento,
      flujoProyectado12M,
      cartera: items,
    };
  }
}
