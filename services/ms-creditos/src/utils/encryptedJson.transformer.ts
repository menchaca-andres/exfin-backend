import type { ValueTransformer } from 'typeorm';
import { decryptAes256Gcm, encryptAes256Gcm } from '@neolend/shared';

/**
 * TypeORM column transformer that serializes JSON and encrypts it with AES-256-GCM
 * using @neolend/shared crypto primitives.
 */
export const EncryptedJsonTransformer: ValueTransformer = {
  to(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    return encryptAes256Gcm(JSON.stringify(value));
  },
  from(value: string | null | undefined): unknown {
    if (value === null || value === undefined) return null;
    const raw = decryptAes256Gcm(value);
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  },
};
