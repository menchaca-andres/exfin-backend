import crypto from 'node:crypto';
import type { ValueTransformer } from 'typeorm';

/**
 * Cifrado de columnas con AES-256-GCM y búsqueda por HMAC-SHA256.
 *
 * Formato guardado: `v1:<iv>:<tag>:<cifrado>`, las tres partes en base64.
 * Claves (del entorno, 32 bytes en base64):
 *   - CIFRADO_CLAVE       → AES-256-GCM. Una por servicio.
 *   - CIFRADO_CLAVE_HMAC  → HMAC de búsqueda. Compartida por todos los servicios,
 *                           para que el mismo documento dé el mismo documentoHash en todos.
 * Generar: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 */

const ALGORITMO = 'aes-256-gcm';
const LARGO_IV = 12;
const LARGO_TAG = 16;
const VERSION = 'v1';

function leerClave(nombre: 'CIFRADO_CLAVE' | 'CIFRADO_CLAVE_HMAC'): Buffer {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(
      `${nombre} no está definida. Genera una con: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`,
    );
  }
  const clave = Buffer.from(valor, 'base64');
  if (clave.length !== 32) {
    throw new Error(`${nombre} debe medir 32 bytes en base64 (mide ${clave.length})`);
  }
  return clave;
}

let claveAes: Buffer | null = null;
let claveHmac: Buffer | null = null;

function obtenerClaveAes(): Buffer {
  if (!claveAes) claveAes = leerClave('CIFRADO_CLAVE');
  return claveAes;
}

function obtenerClaveHmac(): Buffer {
  if (!claveHmac) claveHmac = leerClave('CIFRADO_CLAVE_HMAC');
  return claveHmac;
}

/**
 * Valida las dos claves. Cada servicio con base de datos la llama al arrancar:
 * si falta una o no mide 32 bytes, lanza y el servicio no arranca.
 */
export function validarClavesCifrado(): void {
  claveAes = leerClave('CIFRADO_CLAVE');
  claveHmac = leerClave('CIFRADO_CLAVE_HMAC');
}

/** Solo para pruebas: olvida las claves leídas para volver a leer el entorno. */
export function reiniciarClavesCifrado(): void {
  claveAes = null;
  claveHmac = null;
}

export function cifrar(texto: string): string {
  const iv = crypto.randomBytes(LARGO_IV);
  const cipher = crypto.createCipheriv(ALGORITMO, obtenerClaveAes(), iv);
  const cifrado = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64'), tag.toString('base64'), cifrado.toString('base64')].join(':');
}

export function descifrar(valor: string): string {
  const partes = valor.split(':');
  if (partes.length !== 4 || partes[0] !== VERSION) {
    throw new Error('Valor cifrado con formato inválido (se espera v1:<iv>:<tag>:<cifrado>)');
  }
  const iv = Buffer.from(partes[1], 'base64');
  const tag = Buffer.from(partes[2], 'base64');
  const cifrado = Buffer.from(partes[3], 'base64');
  if (iv.length !== LARGO_IV || tag.length !== LARGO_TAG) {
    throw new Error('Valor cifrado con IV o tag de largo inválido');
  }
  const decipher = crypto.createDecipheriv(ALGORITMO, obtenerClaveAes(), iv);
  decipher.setAuthTag(tag);
  // Si el dato fue alterado, final() lanza "Unsupported state or unable to authenticate data".
  return Buffer.concat([decipher.update(cifrado), decipher.final()]).toString('utf8');
}

/** HMAC-SHA256 en hex (64 caracteres) para buscar por documento sin descifrar. Columna char(64) con índice. */
export function hashBusqueda(valor: string): string {
  return crypto
    .createHmac('sha256', obtenerClaveHmac())
    .update(valor.trim().toUpperCase(), 'utf8')
    .digest('hex');
}

/**
 * Uso: `@Column('text', { transformer: cifradoTransformer }) documento!: string;`
 * Deja pasar null y undefined.
 */
export const cifradoTransformer: ValueTransformer = {
  to(valor: string | null | undefined): string | null | undefined {
    if (valor === null || valor === undefined) return valor;
    return cifrar(String(valor));
  },
  from(valor: string | null | undefined): string | null | undefined {
    if (valor === null || valor === undefined) return valor;
    return descifrar(valor);
  },
};

/**
 * Igual que cifradoTransformer, para objetos y arreglos (por ejemplo el vector biométrico
 * o los datos de las fuentes): los serializa a JSON antes de cifrar. Columna `text`.
 */
export const cifradoJsonTransformer: ValueTransformer = {
  to(valor: unknown): string | null | undefined {
    if (valor === null || valor === undefined) return valor as null | undefined;
    return cifrar(JSON.stringify(valor));
  },
  from(valor: string | null | undefined): unknown {
    if (valor === null || valor === undefined) return valor;
    return JSON.parse(descifrar(valor));
  },
};

/**
 * TypeORM devuelve `numeric` como string. Uso para dinero en USD:
 * `@Column('numeric', { precision: 14, scale: 2, transformer: numericTransformer }) monto!: number;`
 */
export const numericTransformer: ValueTransformer = {
  to(valor: number | null | undefined): number | null | undefined {
    return valor;
  },
  from(valor: string | null | undefined): number | null | undefined {
    if (valor === null || valor === undefined) return valor as null | undefined;
    return Number(valor);
  },
};
