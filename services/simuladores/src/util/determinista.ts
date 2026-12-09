import crypto from 'node:crypto';

/** Semilla de 32 bits a partir de un texto: el mismo texto da siempre la misma semilla. */
export function semilla(texto: string): number {
  return crypto.createHash('sha256').update(texto).digest().readUInt32BE(0);
}

/** PRNG mulberry32: determinista para una semilla dada. Devuelve números en [0, 1). */
export function generador(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function redondear(valor: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round(valor * f) / f;
}

/** Normal estándar con Box-Muller sobre el PRNG dado. */
function normal(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export const DIMENSION_VECTOR = 128;

function normalizar(v: number[]): number[] {
  const norma = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => redondear(x / norma, 6));
}

/** Vector biométrico de 128 números con norma 1. La misma etiqueta da siempre el mismo vector. */
export function vectorBiometrico(etiqueta: string): number[] {
  const rand = generador(semilla(`biometria:${etiqueta}`));
  return normalizar(Array.from({ length: DIMENSION_VECTOR }, () => normal(rand)));
}

/** Variante cercana de un vector (otra foto de la misma cara): similitud coseno ~0.98. */
export function vectorCercano(base: number[], etiqueta: string, ruido = 0.2): number[] {
  const rand = generador(semilla(`ruido:${etiqueta}`));
  const escala = ruido / Math.sqrt(base.length);
  return normalizar(base.map((x) => x + normal(rand) * escala));
}

export function similitudCoseno(a: number[], b: number[]): number {
  let punto = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    punto += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return punto / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Oculta todo menos los últimos 4 caracteres: "70012345" → "****2345". */
export function enmascarar(valor: string): string {
  return valor.length <= 4 ? '****' : `${'*'.repeat(valor.length - 4)}${valor.slice(-4)}`;
}
