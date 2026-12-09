import { perfilPorDocumento, type PerfilDemo } from '@neolend/shared';
import { generador, redondear, semilla } from '../util/determinista';

/**
 * Datos "reales" que cada sistema externo tiene de cada persona.
 * Los perfiles de la demo tienen valores fijos pensados para su resultado esperado;
 * cualquier otro documento recibe datos medios, siempre los mismos para el mismo documento.
 */
export interface DatosExternos {
  buro: {
    encontrado: boolean;
    deudaVigente: number;
    atrasos12m: number;
    calificacion: 'A' | 'B' | 'C' | 'D' | 'E' | 'SIN_HISTORIAL';
    entidadesConDeuda: number;
  };
  servicios: { puntualidadPct: number; mesesHistorial: number; consumoMensualUsd: number };
  billetera: { recargasMes: number; transaccionesMes: number; saldoPromedio: number };
  ecommerce: { compras12m: number; tasaDevolucionesPct: number; ticketPromedioUsd: number };
}

export const DATOS_PERFILES: Record<PerfilDemo, DatosExternos> = {
  BUEN_PAGADOR: {
    buro: { encontrado: true, deudaVigente: 120, atrasos12m: 0, calificacion: 'A', entidadesConDeuda: 1 },
    servicios: { puntualidadPct: 98, mesesHistorial: 60, consumoMensualUsd: 38 },
    billetera: { recargasMes: 8, transaccionesMes: 45, saldoPromedio: 320 },
    ecommerce: { compras12m: 24, tasaDevolucionesPct: 2, ticketPromedioUsd: 35 },
  },
  SIN_HISTORIAL: {
    // No figura en el buró: lo salvan las fuentes alternativas.
    buro: { encontrado: false, deudaVigente: 0, atrasos12m: 0, calificacion: 'SIN_HISTORIAL', entidadesConDeuda: 0 },
    servicios: { puntualidadPct: 92, mesesHistorial: 18, consumoMensualUsd: 22 },
    billetera: { recargasMes: 10, transaccionesMes: 60, saldoPromedio: 150 },
    ecommerce: { compras12m: 15, tasaDevolucionesPct: 3, ticketPromedioUsd: 18 },
  },
  MOROSO: {
    buro: { encontrado: true, deudaVigente: 3800, atrasos12m: 7, calificacion: 'E', entidadesConDeuda: 4 },
    servicios: { puntualidadPct: 45, mesesHistorial: 36, consumoMensualUsd: 30 },
    billetera: { recargasMes: 2, transaccionesMes: 8, saldoPromedio: 12 },
    ecommerce: { compras12m: 6, tasaDevolucionesPct: 35, ticketPromedioUsd: 60 },
  },
  IDENTIDAD_ROBADA: {
    // Datos buenos: lo frena el fraude biométrico, no el scoring.
    buro: { encontrado: true, deudaVigente: 0, atrasos12m: 0, calificacion: 'B', entidadesConDeuda: 0 },
    servicios: { puntualidadPct: 85, mesesHistorial: 40, consumoMensualUsd: 27 },
    billetera: { recargasMes: 5, transaccionesMes: 25, saldoPromedio: 90 },
    ecommerce: { compras12m: 10, tasaDevolucionesPct: 5, ticketPromedioUsd: 25 },
  },
  MONTO_ALTO: {
    buro: { encontrado: true, deudaVigente: 900, atrasos12m: 0, calificacion: 'A', entidadesConDeuda: 2 },
    servicios: { puntualidadPct: 97, mesesHistorial: 84, consumoMensualUsd: 75 },
    billetera: { recargasMes: 12, transaccionesMes: 80, saldoPromedio: 1500 },
    ecommerce: { compras12m: 40, tasaDevolucionesPct: 1, ticketPromedioUsd: 70 },
  },
};

function datosGenericos(documento: string): DatosExternos {
  const r = generador(semilla(`datos:${documento}`));
  const entre = (min: number, max: number) => min + r() * (max - min);
  const encontrado = r() < 0.7;
  const atrasos = encontrado ? Math.floor(entre(0, 4)) : 0;
  const calificaciones = ['A', 'B', 'C', 'D'] as const;
  return {
    buro: {
      encontrado,
      deudaVigente: encontrado ? redondear(entre(0, 2000)) : 0,
      atrasos12m: atrasos,
      calificacion: encontrado ? calificaciones[Math.min(atrasos, 3)] : 'SIN_HISTORIAL',
      entidadesConDeuda: encontrado ? Math.floor(entre(0, 3)) : 0,
    },
    servicios: {
      puntualidadPct: Math.round(entre(60, 95)),
      mesesHistorial: Math.round(entre(6, 72)),
      consumoMensualUsd: redondear(entre(15, 60)),
    },
    billetera: {
      recargasMes: Math.round(entre(1, 12)),
      transaccionesMes: Math.round(entre(5, 70)),
      saldoPromedio: redondear(entre(10, 600)),
    },
    ecommerce: {
      compras12m: Math.round(entre(0, 30)),
      tasaDevolucionesPct: Math.round(entre(0, 15)),
      ticketPromedioUsd: redondear(entre(10, 60)),
    },
  };
}

export function datosDe(documento: string): DatosExternos {
  const perfil = perfilPorDocumento(documento);
  return perfil ? DATOS_PERFILES[perfil.perfil] : datosGenericos(documento.trim());
}
