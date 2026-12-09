import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CreditoAggregate,
  AUTO_APPROVAL_SLA_MS,
} from '../src/domain/credito.aggregate';

test('HU-06 CA-03 & CA-05: auto-approves <= 500 USD with education rate bonus in < 90s', () => {
  const start = new Date(Date.now() - 1200);
  const agg = CreditoAggregate.evaluarSolicitud({
    solicitudId: 'sol-auto-001',
    solicitanteId: 'usr-sol-001',
    montoUsd: 450,
    plazoMeses: 6,
    canalDesembolso: 'BILLETERA',
    cuentaDestino: '70012345',
    puntajeScore: 780,
    resultadoScoring: 'APROBADO',
    buroEstado: 'OK',
    bonificacionEducacion: 2.5,
    solicitudIniciadaEn: start,
    shapValues: [
      { variable: 'buro', valor: 0.9, promedio: 0.6, peso: 0.4, contribucion: 0.12 },
    ],
  });

  const state = agg.requireState();
  assert.equal(state.estado, 'APROBADO');
  assert.equal(state.aprobacionAutomatica, true);
  assert.equal(state.tasaAnualBase, 14.0);
  assert.equal(state.bonificacionTasa, 2.5);
  assert.equal(state.tasaAnualFinal, 11.5);
  assert.equal(state.version, 3);
  assert.ok((state.tiempoTotalMs ?? 0) > 0 && (state.tiempoTotalMs ?? 0) < AUTO_APPROVAL_SLA_MS);
  assert.equal(agg.getUncommittedEvents().length, 3);
});

test('HU-06 CA-04: escalates > 500 USD, degraded bureau, or fraud alert to manual review', () => {
  const agg = CreditoAggregate.evaluarSolicitud({
    solicitudId: 'sol-manual-001',
    solicitanteId: 'usr-sol-001',
    montoUsd: 1200,
    plazoMeses: 12,
    canalDesembolso: 'BANCO',
    cuentaDestino: '1000234567',
    puntajeScore: 710,
    resultadoScoring: 'APROBADO',
    buroEstado: 'FALLBACK_SIN_BURO',
    alertaFraude: {
      riesgo: 'MEDIO',
      motivos: ['MULTIPLES_SOLICITUDES_DISPOSITIVO'],
      similitudBiometrica: 0.81,
    },
  });

  const state = agg.requireState();
  assert.equal(state.estado, 'EN_REVISION_MANUAL');
  assert.equal(state.requiereRevisionManual, true);
  assert.equal(state.aprobacionAutomatica, false);
  assert.ok(state.motivosEscalamiento.some((m) => m.includes('MONTO_SUPERIOR_500_USD')));
  assert.ok(state.motivosEscalamiento.some((m) => m.includes('BURO_CAIDO_SIN_CACHE')));
  assert.ok(state.motivosEscalamiento.some((m) => m.includes('ALERTA_FRAUDE_MEDIO')));
});

test('HU-06 CA-01 & CA-06: manual approval, cobranza events, and time-travel rehydration', () => {
  const t0 = new Date('2026-12-08T18:00:00.000Z');
  const agg = CreditoAggregate.evaluarSolicitud({
    solicitudId: 'sol-tt-001',
    solicitanteId: 'usr-sol-001',
    montoUsd: 900,
    plazoMeses: 12,
    canalDesembolso: 'CORRESPONSAL',
    cuentaDestino: 'AGENTE-LPZ-01',
    puntajeScore: 720,
    resultadoScoring: 'APROBADO',
    buroEstado: 'OK',
    bonificacionEducacion: 1.5,
    solicitudIniciadaEn: t0,
  });

  const eventsAfterEval = agg.getUncommittedEvents();
  const escalationTime = eventsAfterEval[eventsAfterEval.length - 1].occurredAt;

  // Analyst approves manually
  agg.aprobarManualmente({
    analistaId: 'usr-ana-001',
    comentario: 'Ingresos verificados',
    fondoId: 'fondo-latam-02',
  });

  // Cobranza agreement and restructuring
  agg.registrarAcuerdoCobranza({
    creditoId: agg.requireState().creditoId,
    acuerdoId: 'acu-001',
    tipo: 'ACUERDO_PAGO',
    gestorId: 'usr-cob-001',
    detalle: 'Prórroga de 15 días acordada',
  });

  agg.registrarReestructuracion({
    creditoId: agg.requireState().creditoId,
    acuerdoId: 'acu-002',
    nuevoPlazoMeses: 18,
    nuevaTasaAnual: 15.0,
    gestorId: 'usr-cob-001',
  });

  const allEvents = agg.getUncommittedEvents();
  assert.equal(allEvents.length, 6);
  assert.equal(agg.requireState().estado, 'REESTRUCTURADO');
  assert.equal(agg.requireState().plazoMeses, 18);
  assert.equal(agg.requireState().tasaAnualFinal, 15.0);
  assert.equal(agg.requireState().acuerdosCobranza.length, 1);

  // Time-travel back to right after escalation (before analyst approval)
  const pastAgg = CreditoAggregate.rehydrate(allEvents, escalationTime);
  const pastState = pastAgg.requireState();
  assert.equal(pastState.estado, 'EN_REVISION_MANUAL');
  assert.equal(pastState.version, 3);
  assert.equal(pastState.revisadoPor, null);
  assert.equal(pastState.plazoMeses, 12);
});
