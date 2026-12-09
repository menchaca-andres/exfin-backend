import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '@neolend/shared';
import { datosDe } from '../config/datosPerfiles';
import { esperar, generador, redondear, semilla } from '../util/determinista';

/**
 * Fuentes alternativas de datos: servicios públicos, billeteras y e-commerce.
 * Historiales de 12 meses coherentes con el perfil: los totales salen de sumar los meses.
 */
export const fuentesRouter = Router();

function validarDocumento(req: Request, _res: Response, next: NextFunction) {
  if (!/^[0-9A-Za-z-]{4,20}$/.test(req.params.documento ?? '')) {
    next(new AppError('VALIDATION_ERROR', 'Documento inválido', 400, { documento: req.params.documento }));
    return;
  }
  next();
}

/** Latencia de una API real: entre 100 y 500 ms. */
async function latencia() {
  await esperar(100 + Math.floor(Math.random() * 400));
}

/** Los últimos `n` meses cerrados, del más antiguo al más reciente, como "AAAA-MM". */
function ultimosMeses(n: number): string[] {
  const hoy = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - (n - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

const TIPOS_SERVICIO = [
  { tipo: 'LUZ', proveedor: 'Distribuidora Eléctrica Simulada', peso: 0.45 },
  { tipo: 'AGUA', proveedor: 'Empresa de Agua Simulada', peso: 0.2 },
  { tipo: 'TELEFONIA', proveedor: 'Operador Móvil Simulado', peso: 0.35 },
] as const;

fuentesRouter.get('/fuentes/servicios-publicos/:documento', validarDocumento, async (req, res) => {
  const documento = req.params.documento;
  const { servicios } = datosDe(documento);
  const rand = generador(semilla(`servicios:${documento}`));
  const meses = ultimosMeses(Math.min(12, servicios.mesesHistorial));

  const facturas = meses.flatMap((mes) =>
    TIPOS_SERVICIO.map((s) => ({
      mes,
      tipo: s.tipo,
      monto: redondear(servicios.consumoMensualUsd * s.peso * (0.85 + rand() * 0.3)),
      aTiempo: true,
      diasAtraso: 0,
    })),
  );
  // Marca como atrasadas las facturas necesarias para llegar a la puntualidad del perfil.
  const atrasadas = Math.round(facturas.length * (1 - servicios.puntualidadPct / 100));
  const indices = facturas.map((_, i) => i).sort(() => rand() - 0.5).slice(0, atrasadas);
  for (const i of indices) {
    facturas[i].aTiempo = false;
    facturas[i].diasAtraso = 3 + Math.floor(rand() * 40);
  }
  const puntuales = facturas.filter((f) => f.aTiempo).length;

  await latencia();
  res.json({
    fuente: 'SERVICIOS_PUBLICOS',
    documento,
    consultadoEn: new Date().toISOString(),
    puntualidadServicios: facturas.length ? redondear((puntuales / facturas.length) * 100, 1) : 0,
    mesesHistorialServicios: servicios.mesesHistorial,
    servicios: TIPOS_SERVICIO.map(({ tipo, proveedor }) => ({ tipo, proveedor })),
    facturas,
  });
});

fuentesRouter.get('/fuentes/billeteras/:documento', validarDocumento, async (req, res) => {
  const documento = req.params.documento;
  const { billetera } = datosDe(documento);
  const rand = generador(semilla(`billetera:${documento}`));
  const variar = (base: number) => base * (0.75 + rand() * 0.5);

  const meses = ultimosMeses(12).map((mes) => ({
    mes,
    recargasMoviles: Math.max(0, Math.round(variar(billetera.recargasMes))),
    transacciones: Math.max(0, Math.round(variar(billetera.transaccionesMes))),
    saldoPromedio: redondear(variar(billetera.saldoPromedio)),
  }));
  const promedio = (f: (m: (typeof meses)[number]) => number) =>
    meses.reduce((s, m) => s + f(m), 0) / meses.length;

  await latencia();
  res.json({
    fuente: 'BILLETERAS',
    documento,
    consultadoEn: new Date().toISOString(),
    recargasMovilesMes: redondear(promedio((m) => m.recargasMoviles), 1),
    transaccionesBilleteraMes: redondear(promedio((m) => m.transacciones), 1),
    saldoPromedioBilletera: redondear(promedio((m) => m.saldoPromedio)),
    billeteras: [{ proveedor: 'Billetera Móvil Simulada', activaDesde: ultimosMeses(12)[0] }],
    meses,
  });
});

fuentesRouter.get('/fuentes/ecommerce/:documento', validarDocumento, async (req, res) => {
  const documento = req.params.documento;
  const { ecommerce } = datosDe(documento);
  const rand = generador(semilla(`ecommerce:${documento}`));

  // Reparte las compras del año entre los 12 meses.
  const porMes = new Array(12).fill(0);
  for (let i = 0; i < ecommerce.compras12m; i++) porMes[Math.floor(rand() * 12)]++;
  const problematicas = Math.round((ecommerce.compras12m * ecommerce.tasaDevolucionesPct) / 100);
  const contracargos = Math.floor(problematicas / 3);
  const devoluciones = problematicas - contracargos;

  await latencia();
  res.json({
    fuente: 'ECOMMERCE',
    documento,
    consultadoEn: new Date().toISOString(),
    comprasEcommerce12m: ecommerce.compras12m,
    tasaDevoluciones: ecommerce.compras12m
      ? redondear((problematicas / ecommerce.compras12m) * 100, 1)
      : 0,
    devoluciones,
    contracargos,
    montoTotalUsd: redondear(ecommerce.compras12m * ecommerce.ticketPromedioUsd),
    meses: ultimosMeses(12).map((mes, i) => ({ mes, compras: porMes[i] })),
  });
});
