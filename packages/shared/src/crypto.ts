import crypto from 'node:crypto';
import type { ValueTransformer } from 'typeorm';

const AES_ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;
const DEFAULT_DEV_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const DEFAULT_BLIND_SECRET = 'neolend-blind-index-dev-secret-change-in-prod';

function resolveAesKey(keyHex?: string): Buffer {
  const hex = keyHex || process.env.AES_ENCRYPTION_KEY || DEFAULT_DEV_KEY;
  const buf = Buffer.from(hex, 'hex');
  if (buf.length !== 32) {
    throw new Error('AES_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)');
  }
  return buf;
}

export function encryptAes256Gcm(plaintext: string, keyHex?: string): string {
  const key = resolveAesKey(keyHex);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptAes256Gcm(payload: string, keyHex?: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    return payload;
  }
  const key = resolveAesKey(keyHex);
  const [ivB64, authTagB64, encryptedB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const encrypted = Buffer.from(encryptedB64, 'base64');
  const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * TypeORM column transformer using AES-256-GCM with a random 12-byte IV per write.
 * Because ciphertexts are non-deterministic, store a parallel blindIndex() column
 * whenever you need exact-match SQL lookups (e.g. searching by CI).
 */
export const EncryptedColumnTransformer: ValueTransformer = {
  to(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    return encryptAes256Gcm(String(value));
  },
  from(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    return decryptAes256Gcm(value);
  },
};

/**
 * Deterministic HMAC-SHA256 blind index for searching encrypted columns (e.g. CI).
 */
export function blindIndex(value: string, secret?: string): string {
  const key = secret || process.env.BLIND_INDEX_SECRET || DEFAULT_BLIND_SECRET;
  return crypto
    .createHmac('sha256', key)
    .update(value.trim().toLowerCase())
    .digest('hex');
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
