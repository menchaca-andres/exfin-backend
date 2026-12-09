import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  cifrar,
  descifrar,
  hashBusqueda,
  cifradoTransformer,
  cifradoJsonTransformer,
  validarClavesCifrado,
  reiniciarClavesCifrado,
} from '../src/cifrado';

before(() => {
  process.env.CIFRADO_CLAVE = crypto.randomBytes(32).toString('base64');
  process.env.CIFRADO_CLAVE_HMAC = crypto.randomBytes(32).toString('base64');
  reiniciarClavesCifrado();
});

test('ida y vuelta: descifrar(cifrar(x)) === x', () => {
  const texto = 'CI 4789123 · María Quispe Ñandú';
  const cifrado = cifrar(texto);
  assert.match(cifrado, /^v1:[^:]+:[^:]+:[^:]+$/);
  assert.ok(!cifrado.includes('4789123'));
  assert.equal(descifrar(cifrado), texto);
});

test('dos cifrados del mismo texto dan resultados distintos (IV aleatorio)', () => {
  const a = cifrar('4789123');
  const b = cifrar('4789123');
  assert.notEqual(a, b);
  assert.equal(descifrar(a), descifrar(b));
});

test('un byte alterado hace fallar descifrar', () => {
  const [v, iv, tag, datos] = cifrar('cuenta destino 123456789').split(':');
  const bytes = Buffer.from(datos, 'base64');
  bytes[0] ^= 0x01;
  const alterado = [v, iv, tag, bytes.toString('base64')].join(':');
  assert.throws(() => descifrar(alterado));
});

test('el mismo valor da el mismo hash de búsqueda', () => {
  const h1 = hashBusqueda('4789123');
  const h2 = hashBusqueda(' 4789123 ');
  assert.equal(h1, h2);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.notEqual(hashBusqueda('4789123'), hashBusqueda('9012345'));
});

test('los transformers dejan pasar null y cifran objetos', () => {
  assert.equal(cifradoTransformer.to(null), null);
  assert.equal(cifradoTransformer.from(null), null);
  const vector = [0.1, 0.2, 0.3];
  const guardado = cifradoJsonTransformer.to(vector);
  assert.equal(typeof guardado, 'string');
  assert.deepEqual(cifradoJsonTransformer.from(guardado), vector);
});

test('sin clave o con clave de largo incorrecto el servicio no arranca', () => {
  const original = process.env.CIFRADO_CLAVE;
  try {
    delete process.env.CIFRADO_CLAVE;
    assert.throws(() => validarClavesCifrado(), /CIFRADO_CLAVE/);
    process.env.CIFRADO_CLAVE = crypto.randomBytes(16).toString('base64');
    assert.throws(() => validarClavesCifrado(), /32 bytes/);
  } finally {
    process.env.CIFRADO_CLAVE = original;
    reiniciarClavesCifrado();
  }
});
