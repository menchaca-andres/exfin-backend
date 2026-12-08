import {
  AppError,
  TOPICS,
  type CobranzaAcuerdoCreadoPayload,
  type CobranzaCuotaVencidaPayload,
  type CobranzaPagoRegistradoPayload,
  type CreditoDesembolsadoPayload,
  type CreditoReestructuradoPayload,
} from '@neolend/shared';
import type { CanalRecordatorio, CuotaCobranzaEntity } from '../entities/Cobranza.entities';
import { eventBus } from '../events/producers/event.producer';
import type { CobranzaRepository } from '../repositories/cobranza.repository';

export class CobranzaService {
  private relojSimulado = new Date();
  private diasAdelantados = 0;

  constructor(private readonly repo: CobranzaRepository) {}

  getClockState() {
    return {
      relojSimulado: this.relojSimulado.toISOString(),
      diasAdelantados: this.diasAdelantados,
    };
  }

  async ensureSeeded(): Promise<void> {
    const existing = await this.repo.countCuotas();
    if (existing > 0) return;

    await this.generarPlanDesdeDesembolso(
      {
        desembolsoId: 'des-seed-001',
        creditoId: 'CRED-2026-001',
        solicitudId: 'sol-seed-001',
        solicitanteId: 'usr-solicitante-01',
        fondoId: 'FONDO-ANDES-01',
        montoUsd: 450,
        plazoMeses: 3,
        tasaAnualFinal: 14.0,
        canal: 'BILLETERA',
        referenciaUnica: 'REF-SEED-001',
      },
      'WHATSAPP',
      '+59171234567',
    );

    await this.generarPlanDesdeDesembolso(
      {
        desembolsoId: 'des-seed-002',
        creditoId: 'CRED-2026-002',
        solicitudId: 'sol-seed-002',
        solicitanteId: 'usr-solicitante-02',
        fondoId: 'FONDO-ANDES-01',
        montoUsd: 1200,
        plazoMeses: 4,
        tasaAnualFinal: 16.5,
        canal: 'BANCO',
        referenciaUnica: 'REF-SEED-002',
      },
      'EMAIL',
      'carlos.mendoza@correo.bo',
    );
  }

  async generarPlanDesdeDesembolso(
    payload: CreditoDesembolsadoPayload,
    canalPreferido: CanalRecordatorio = 'WHATSAPP',
    contactoCliente = '+59170011223',
  ): Promise<CuotaCobranzaEntity[]> {
    const existentes = await this.repo.findCuotas(payload.creditoId);
    if (existentes.length > 0) return existentes;

    const totalCuotas = Math.max(1, payload.plazoMeses);
    const interesTotal = payload.montoUsd * (payload.tasaAnualFinal / 100) * (totalCuotas / 12);
    const totalPagar = Number((payload.montoUsd + interesTotal).toFixed(2));
    const montoCuota = Number((totalPagar / totalCuotas).toFixed(2));

    const items: Partial<CuotaCobranzaEntity>[] = [];
    for (let i = 1; i <= totalCuotas; i++) {
      const vence = new Date(this.relojSimulado.getTime() + i * 30 * 24 * 60 * 60 * 1000);
      items.push({
        creditoId: payload.creditoId,
        solicitanteId: payload.solicitanteId,
        contactoCliente,
        canalPreferido,
        numeroCuota: i,
        totalCuotas,
        montoCuotaUsd: montoCuota,
        saldoCreditoUsd: Number(Math.max(0, totalPagar - montoCuota * (i - 1)).toFixed(2)),
        fechaVencimiento: vence,
        estado: 'PENDIENTE',
        diasMora: 0,
        reportadoBuro: false,
      });
    }

    const guardadas = await this.repo.saveCuotas(items);
    if (guardadas[0]) {
      await this.repo.saveRecordatorio({
        creditoId: payload.creditoId,
        cuotaId: guardadas[0].id,
        tipo: 'PREVENTIVO_3D',
        canal: canalPreferido,
        mensaje: `Plan generado para ${payload.creditoId}: ${totalCuotas} cuotas de USD ${montoCuota}. Primer vencimiento: ${guardadas[0].fechaVencimiento.toISOString().slice(0, 10)}.`,
      });
    }

    return guardadas;
  }

  async listarResumen(creditoId?: string) {
    await this.ensureSeeded();
    const [cuotas, recordatorios, acuerdos] = await Promise.all([
      this.repo.findCuotas(creditoId),
      this.repo.findRecordatorios(25),
      this.repo.findAcuerdos(),
    ]);

    return {
      ...this.getClockState(),
      kpis: {
        totalCuotas: cuotas.length,
        pendientes: cuotas.filter((c) => c.estado === 'PENDIENTE').length,
        pagadas: cuotas.filter((c) => c.estado === 'PAGADA').length,
        enMora: cuotas.filter((c) => c.estado === 'EN_MORA').length,
        reportadasBuro: cuotas.filter((c) => c.reportadoBuro).length,
      },
      cuotas,
      recordatorios,
      acuerdos,
    };
  }

  async adelantarReloj(dias: number) {
    await this.ensureSeeded();
    this.diasAdelantados += dias;
    this.relojSimulado = new Date(this.relojSimulado.getTime() + dias * 24 * 60 * 60 * 1000);

    const cuotas = await this.repo.findCuotas();
    const msDia = 24 * 60 * 60 * 1000;
    let recordatoriosEnviados = 0;
    let cuotasEnMora = 0;
    let reportesBuroGenerados = 0;

    for (const c of cuotas) {
      if (c.estado === 'PAGADA') continue;

      const diffDias = Math.floor(
        (this.relojSimulado.getTime() - new Date(c.fechaVencimiento).getTime()) / msDia,
      );

      if (diffDias >= -3 && diffDias < 0) {
        await this.repo.saveRecordatorio({
          creditoId: c.creditoId,
          cuotaId: c.id,
          tipo: 'PREVENTIVO_3D',
          canal: c.canalPreferido,
          mensaje: `[Recordatorio -3d] Tu cuota #${c.numeroCuota} de USD ${c.montoCuotaUsd} (${c.creditoId}) vence en ${Math.abs(diffDias)} días.`,
        });
        recordatoriosEnviados++;
      } else if (diffDias === 0) {
        await this.repo.saveRecordatorio({
          creditoId: c.creditoId,
          cuotaId: c.id,
          tipo: 'DIA_VENCIMIENTO',
          canal: c.canalPreferido,
          mensaje: `[Vencimiento HOY] Cuota #${c.numeroCuota} de USD ${c.montoCuotaUsd} (${c.creditoId}) vence hoy.`,
        });
        recordatoriosEnviados++;
      } else if (diffDias > 0) {
        const reportarAhora = diffDias > 30 && !c.reportadoBuro;
        c.estado = 'EN_MORA';
        c.diasMora = diffDias;
        if (diffDias > 30) c.reportadoBuro = true;
        await this.repo.updateCuota(c);
        cuotasEnMora++;

        await this.repo.saveRecordatorio({
          creditoId: c.creditoId,
          cuotaId: c.id,
          tipo: 'MORA',
          canal: c.canalPreferido,
          mensaje: `[Alerta Mora ${diffDias}d] Cuota #${c.numeroCuota} (${c.creditoId}) vencida hace ${diffDias} días.${diffDias > 30 ? ' REPORTADO AL BURÓ DE CRÉDITO.' : ''}`,
        });
        recordatoriosEnviados++;

        if (reportarAhora) reportesBuroGenerados++;

        const evMora: CobranzaCuotaVencidaPayload = {
          creditoId: c.creditoId,
          cuotaId: c.id,
          numeroCuota: c.numeroCuota,
          diasMora: diffDias,
          montoVencidoUsd: Number(c.montoCuotaUsd),
          reportadoBuro: c.reportadoBuro,
        };
        await eventBus.publish(TOPICS.COBRANZA_CUOTA_VENCIDA, evMora, { key: c.creditoId }).catch(() => undefined);
      }
    }

    return {
      mensaje: `Reloj adelantado +${dias} días (Total: +${this.diasAdelantados}d)`,
      ...this.getClockState(),
      resumenSimulacion: {
        recordatoriosEnviados,
        cuotasEnMora,
        reportesBuroGenerados,
      },
    };
  }

  async registrarPago(cuotaId: string) {
    const cuota = await this.repo.findCuotaById(cuotaId);
    if (!cuota) throw new AppError('CUOTA_NOT_FOUND', 'Cuota no encontrada', 404);
    if (cuota.estado === 'PAGADA') {
      throw new AppError('CUOTA_ALREADY_PAID', 'La cuota ya fue pagada', 409);
    }

    cuota.estado = 'PAGADA';
    cuota.diasMora = 0;
    cuota.pagadaEn = new Date(this.relojSimulado);
    const nuevoSaldo = Number(Math.max(0, Number(cuota.saldoCreditoUsd) - Number(cuota.montoCuotaUsd)).toFixed(2));
    cuota.saldoCreditoUsd = nuevoSaldo;
    await this.repo.updateCuota(cuota);

    const payload: CobranzaPagoRegistradoPayload = {
      creditoId: cuota.creditoId,
      cuotaId: cuota.id,
      montoPagadoUsd: Number(cuota.montoCuotaUsd),
      saldoRestanteUsd: nuevoSaldo,
    };
    await eventBus.publish(TOPICS.COBRANZA_PAGO_REGISTRADO, payload, { key: cuota.creditoId }).catch(() => undefined);

    return {
      mensaje: `Pago registrado para cuota #${cuota.numeroCuota} (${cuota.creditoId})`,
      cuota,
    };
  }

  async crearAcuerdo(input: {
    creditoId: string;
    tipo: 'ACUERDO_PAGO' | 'REESTRUCTURACION';
    gestorId: string;
    nuevoPlazoMeses: number;
    nuevaTasaAnual: number;
    detalle: string;
  }) {
    const cuotasCredito = await this.repo.findCuotas(input.creditoId);
    if (cuotasCredito.length === 0) {
      throw new AppError('CREDITO_NOT_FOUND', 'No existen cuotas para el crédito indicado', 404);
    }

    const pendientes = cuotasCredito.filter((c) => c.estado !== 'PAGADA');
    const capitalPendiente = pendientes.reduce((acc, c) => acc + Number(c.montoCuotaUsd), 0);
    const base = cuotasCredito[0];

    const acuerdo = await this.repo.saveAcuerdo({
      creditoId: input.creditoId,
      tipo: input.tipo,
      gestorId: input.gestorId,
      nuevoPlazoMeses: input.nuevoPlazoMeses,
      nuevaTasaAnual: input.nuevaTasaAnual,
      detalle: input.detalle,
    });

    if (capitalPendiente > 0) {
      const montoNuevo = Number((capitalPendiente / input.nuevoPlazoMeses).toFixed(2));
      const nuevas: Partial<CuotaCobranzaEntity>[] = [];
      for (let i = 1; i <= input.nuevoPlazoMeses; i++) {
        nuevas.push({
          creditoId: input.creditoId,
          solicitanteId: base.solicitanteId,
          contactoCliente: base.contactoCliente,
          canalPreferido: base.canalPreferido,
          numeroCuota: i,
          totalCuotas: input.nuevoPlazoMeses,
          montoCuotaUsd: montoNuevo,
          saldoCreditoUsd: Number(Math.max(0, capitalPendiente - montoNuevo * (i - 1)).toFixed(2)),
          fechaVencimiento: new Date(this.relojSimulado.getTime() + i * 30 * 24 * 60 * 60 * 1000),
          estado: 'REESTRUCTURADA',
          diasMora: 0,
          reportadoBuro: false,
        });
      }
      await this.repo.replacePendientesCredito(input.creditoId, nuevas);
    }

    const evAcuerdo: CobranzaAcuerdoCreadoPayload = {
      creditoId: input.creditoId,
      acuerdoId: acuerdo.id,
      tipo: input.tipo,
      gestorId: input.gestorId,
      detalle: input.detalle,
    };
    await eventBus.publish(TOPICS.COBRANZA_ACUERDO_CREADO, evAcuerdo, { key: input.creditoId }).catch(() => undefined);

    if (input.tipo === 'REESTRUCTURACION') {
      const evReest: CreditoReestructuradoPayload = {
        creditoId: input.creditoId,
        acuerdoId: acuerdo.id,
        nuevoPlazoMeses: input.nuevoPlazoMeses,
        nuevaTasaAnual: input.nuevaTasaAnual,
        gestorId: input.gestorId,
      };
      await eventBus.publish(TOPICS.CREDITO_REESTRUCTURADO, evReest, { key: input.creditoId }).catch(() => undefined);
    }

    return {
      mensaje: `${input.tipo === 'REESTRUCTURACION' ? 'Reestructuración' : 'Acuerdo de pago'} registrado para ${input.creditoId}`,
      acuerdo,
    };
  }
}
