import { generateEd25519KeyPair, sha256Hex } from '@neolend/shared';
import { AppDataSource } from '../config/dataSource';
import { ClaveFirma } from '../entities/ClaveFirma.entity';

export interface ActiveSigningKey {
  fingerprint: string;
  algoritmo: 'Ed25519';
  publicKeyPem: string;
  privateKeyPem: string;
}

let cachedKey: ActiveSigningKey | null = null;

export async function getOrCreateSigningKey(): Promise<ActiveSigningKey> {
  if (cachedKey) return cachedKey;

  const envPriv = process.env.AUDITORIA_PRIVATE_KEY_PEM;
  const envPub = process.env.AUDITORIA_PUBLIC_KEY_PEM;
  if (envPriv && envPub) {
    cachedKey = {
      fingerprint: sha256Hex(envPub),
      algoritmo: 'Ed25519',
      publicKeyPem: envPub,
      privateKeyPem: envPriv,
    };
    return cachedKey;
  }

  const repo = AppDataSource.getRepository(ClaveFirma);
  const existing = await repo.find({ order: { creadoEn: 'ASC' }, take: 1 });
  if (existing.length > 0) {
    cachedKey = {
      fingerprint: existing[0].fingerprint,
      algoritmo: 'Ed25519',
      publicKeyPem: existing[0].publicKeyPem,
      privateKeyPem: existing[0].privateKeyPem,
    };
    return cachedKey;
  }

  const pair = generateEd25519KeyPair();
  const fingerprint = sha256Hex(pair.publicKeyPem);
  const entity = repo.create({
    fingerprint,
    algoritmo: 'Ed25519',
    publicKeyPem: pair.publicKeyPem,
    privateKeyPem: pair.privateKeyPem,
  });

  try {
    await repo.save(entity);
  } catch {
    const fallback = await repo.find({ order: { creadoEn: 'ASC' }, take: 1 });
    if (fallback.length > 0) {
      cachedKey = {
        fingerprint: fallback[0].fingerprint,
        algoritmo: 'Ed25519',
        publicKeyPem: fallback[0].publicKeyPem,
        privateKeyPem: fallback[0].privateKeyPem,
      };
      return cachedKey;
    }
  }

  cachedKey = {
    fingerprint,
    algoritmo: 'Ed25519',
    publicKeyPem: pair.publicKeyPem,
    privateKeyPem: pair.privateKeyPem,
  };
  return cachedKey;
}
