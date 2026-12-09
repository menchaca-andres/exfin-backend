/**
 * Nombres exactos de las variables del modelo de scoring.
 * Los usan ms-scoring (cálculo), ms-auditoria (registro) y la pantalla del analista (SHAP).
 * Nadie inventa otros nombres.
 *
 * Sexo, edad y zona NO son variables del modelo: van aparte en MetadataDemografica,
 * solo para el reporte de sesgo.
 */

export type FuenteVariable = 'SERVICIOS_PUBLICOS' | 'BILLETERAS' | 'ECOMMERCE' | 'BURO' | 'EDUCACION';

export interface DefinicionVariable {
  nombre: string;
  fuente: FuenteVariable;
  descripcion: string;
  unidad: string;
}

export const VARIABLES_MODELO = [
  'puntualidadServicios',
  'mesesHistorialServicios',
  'recargasMovilesMes',
  'transaccionesBilleteraMes',
  'saldoPromedioBilletera',
  'comprasEcommerce12m',
  'tasaDevoluciones',
  'deudaBuroVigente',
  'atrasosBuro12m',
  'nivelEducacion',
] as const;

export type VariableModelo = (typeof VARIABLES_MODELO)[number];

/** Vector de entrada del modelo: un número por variable. */
export type VariablesEntrada = Record<VariableModelo, number>;

export const DEFINICION_VARIABLES: Record<VariableModelo, DefinicionVariable> = {
  puntualidadServicios: {
    nombre: 'puntualidadServicios',
    fuente: 'SERVICIOS_PUBLICOS',
    descripcion: '% de facturas pagadas a tiempo en 12 meses',
    unidad: '%',
  },
  mesesHistorialServicios: {
    nombre: 'mesesHistorialServicios',
    fuente: 'SERVICIOS_PUBLICOS',
    descripcion: 'Meses con servicios a su nombre',
    unidad: 'meses',
  },
  recargasMovilesMes: {
    nombre: 'recargasMovilesMes',
    fuente: 'BILLETERAS',
    descripcion: 'Recargas móviles promedio por mes',
    unidad: 'recargas/mes',
  },
  transaccionesBilleteraMes: {
    nombre: 'transaccionesBilleteraMes',
    fuente: 'BILLETERAS',
    descripcion: 'Movimientos promedio por mes',
    unidad: 'mov/mes',
  },
  saldoPromedioBilletera: {
    nombre: 'saldoPromedioBilletera',
    fuente: 'BILLETERAS',
    descripcion: 'Saldo promedio en USD',
    unidad: 'USD',
  },
  comprasEcommerce12m: {
    nombre: 'comprasEcommerce12m',
    fuente: 'ECOMMERCE',
    descripcion: 'Compras en 12 meses',
    unidad: 'compras',
  },
  tasaDevoluciones: {
    nombre: 'tasaDevoluciones',
    fuente: 'ECOMMERCE',
    descripcion: '% de compras devueltas o con contracargo',
    unidad: '%',
  },
  deudaBuroVigente: {
    nombre: 'deudaBuroVigente',
    fuente: 'BURO',
    descripcion: 'Deuda vigente en USD',
    unidad: 'USD',
  },
  atrasosBuro12m: {
    nombre: 'atrasosBuro12m',
    fuente: 'BURO',
    descripcion: 'Atrasos en 12 meses',
    unidad: 'atrasos',
  },
  nivelEducacion: {
    nombre: 'nivelEducacion',
    fuente: 'EDUCACION',
    descripcion: 'Nivel de educación financiera, de 0 a 5',
    unidad: 'nivel',
  },
};

export function esVariableModelo(nombre: string): nombre is VariableModelo {
  return (VARIABLES_MODELO as readonly string[]).includes(nombre);
}
