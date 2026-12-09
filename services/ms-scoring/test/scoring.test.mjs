import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explain, seedModels } from '../dist/services/model.service.js';
import { BureauCircuit } from '../dist/services/bureau.service.js';

test('las contribuciones reconstruyen los log-odds de la regresión logística', () => {
  const model = seedModels[0];
  const values = { ...model.promedios, buro: .94, educacion: .6, recargas: .88 };
  const result = explain(model, values, false);
  const logOdds = Object.entries(values).reduce((sum, [name, value]) => sum + model.pesos[name] * value, model.intercepto);
  assert.ok(Math.abs(result.logOdds - logOdds) < 1e-10);
  assert.ok(result.puntaje >= 300 && result.puntaje <= 850);
  const fallback = explain(model, values, true);
  assert.equal(fallback.shapValues.find(item => item.variable === 'buro').contribucion, 0);
});

test('el circuito abre con 5 fallos de 10 y admite una sola prueba a los 30 segundos', () => {
  let now = 50;
  const circuit = new BureauCircuit(() => now);
  const old = circuit.admit();
  for (let i = 0; i < 10; i++) circuit.complete(circuit.admit(), i >= 5);
  assert.equal(circuit.status(), 'OPEN');
  assert.equal(circuit.admit(), undefined);
  now += 30_000;
  assert.equal(circuit.status(), 'HALF_OPEN');
  const probe = circuit.admit();
  assert.equal(circuit.admit(), undefined);
  circuit.complete(probe, true);
  circuit.complete(old, false);
  assert.equal(circuit.status(), 'CLOSED');
});
