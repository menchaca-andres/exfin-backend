import crypto from 'node:crypto';
import type { ValueTransformer } from 'typeorm';

import { cifrar, cifradoTransformer, descifrar, hashBusqueda } from './cifrado';

/**
 * El cifrado de columnas vive en ./cifrado.ts (cifrar, descifrar, cifradoTransformer,
 * cifradoJsonTransformer, hashBusqueda). Estos alias se mantienen por compatibilidad
 * con los nombres de la estructura inicial.
 * @deprecated usar cifradoTransformer
 */
export const EncryptedColumnTransformer: ValueTransformer = cifradoTransformer;

/** @deprecated usar hashBusqueda */
export function blindIndex(value: string): string {
  return hashBusqueda(value);
}

/**
 * @deprecated usar cifrar. Se mantiene para ms-fraude y ms-scoring: escribe en el
 * mismo formato que lee EncryptedColumnTransformer. La clave sale de CIFRADO_CLAVE.
 */
export function encryptAes256Gcm(plaintext: string): string {
  return cifrar(plaintext);
}

/** @deprecated usar descifrar */
export function decryptAes256Gcm(payload: string): string {
  return descifrar(payload);
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const entries = keys.map(
    (k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`,
  );
  return `{${entries.join(',')}}`;
}

export function sha256Hex(input: string | object): string {
  const serialized = typeof input === 'string' ? input : canonicalJson(input);
  return crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
}

export interface Ed25519KeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

export function generateEd25519KeyPair(): Ed25519KeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

export function signEd25519(payload: string | object, privateKeyPem: string): string {
  const data = Buffer.from(
    typeof payload === 'string' ? payload : canonicalJson(payload),
    'utf8',
  );
  return crypto.sign(null, data, privateKeyPem).toString('base64');
}

export function verifyEd25519(
  payload: string | object,
  signatureBase64: string,
  publicKeyPem: string,
): boolean {
  const data = Buffer.from(
    typeof payload === 'string' ? payload : canonicalJson(payload),
    'utf8',
  );
  return crypto.verify(
    null,
    data,
    publicKeyPem,
    Buffer.from(signatureBase64, 'base64'),
  );
}
