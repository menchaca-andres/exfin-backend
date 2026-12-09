import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  AppError,
  PERFILES_DEMO,
  PERFILES_SOLICITANTE,
  type PerfilDemo,
  type PerfilSolicitante,
} from '@neolend/shared';
import {
  DIMENSION_VECTOR,
  esperar,
  generador,
  semilla,
  similitudCoseno,
  vectorBiometrico,
  vectorCercano,
} from '../util/determinista';

/**
 * OCR del documento y biometría simulada. Todo se procesa en memoria dentro de este contenedor:
 * la imagen no se guarda ni se envía a ningún servicio externo (residencia de datos biométricos).
 */
export const ocrRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new AppError('VALIDATION_ERROR', 'El documento debe ser una imagen o un PDF', 400, { mimetype: file.mimetype }));
    }
  },
});

/** El vector de un perfil de la demo: siempre el mismo. */
export function vectorDePerfil(perfil: PerfilDemo): number[] {
  return vectorBiometrico(`perfil:${perfil}`);
}

const NOMBRES = { F: ['Ana', 'Carla', 'Sofía', 'Paola'], M: ['Jorge', 'Luis', 'Miguel', 'Andrés'] } as const;
const APELLIDOS = ['Gutiérrez', 'Mamani', 'Rojas', 'Flores', 'Vargas', 'López', 'Torrez', 'Cruz'];

/** Persona sintética para una imagen que no es de un perfil de la demo: depende solo de la imagen. */
function personaSintetica(huella: string): PerfilSolicitante {
  const r = generador(semilla(`ocr:${huella}`));
  const elegir = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const sexo: 'F' | 'M' = r() < 0.5 ? 'F' : 'M';
  const anio = 1960 + Math.floor(r() * 45);
  const mes = String(1 + Math.floor(r() * 12)).padStart(2, '0');
  const dia = String(1 + Math.floor(r() * 28)).padStart(2, '0');
  return {
    perfil: 'BUEN_PAGADOR', // no se usa: solo para cumplir el tipo
    documento: String(1_000_000 + Math.floor(r() * 8_999_999)),
    nombres: elegir(NOMBRES[sexo]),
    apellidos: `${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`,
    fechaNacimiento: `${anio}-${mes}-${dia}`,
    sexo,
    zona: elegir(['La Paz', 'El Alto', 'Cochabamba', 'Santa Cruz', 'Sucre', 'Tarija']),
    montoSugerido: 0,
    plazoSugeridoMeses: 0,
    resultadoEsperado: '',
  };
}

function subirDocumento(req: Request, res: Response, next: NextFunction) {
  upload.any()(req, res, (err: unknown) => {
    if (err instanceof AppError) return next(err);
    if (err) {
      return next(new AppError('VALIDATION_ERROR', (err as Error).message, 400));
    }
    next();
  });
}

ocrRouter.post('/ocr/documento', subirDocumento, async (req: Request, res: Response, next: NextFunction) => {
  const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
  const imagen = archivos[0];
  if (!imagen) {
    next(new AppError('VALIDATION_ERROR', 'Falta la imagen del documento (multipart, campo "imagen")', 400));
    return;
  }

  const perfilPedido = String(req.body?.perfilDemo ?? '').trim().toUpperCase();
  if (perfilPedido && !(PERFILES_DEMO as readonly string[]).includes(perfilPedido)) {
    next(
      new AppError('VALIDATION_ERROR', 'perfilDemo inválido', 400, {
        perfilDemo: perfilPedido,
        permitidos: PERFILES_DEMO,
      }),
    );
    return;
  }

  const inicio = Date.now();
  const huella = crypto.createHash('sha256').update(imagen.buffer).digest('hex');
  const perfil = perfilPedido ? (perfilPedido as PerfilDemo) : null;
  const persona = perfil ? PERFILES_SOLICITANTE[perfil] : personaSintetica(huella);
  const vector = perfil ? vectorDePerfil(perfil) : vectorBiometrico(`imagen:${huella}`);

  await esperar(300 + Math.floor(Math.random() * 500)); // tiempo de "lectura"

  res.json({
    documento: persona.documento,
    nombres: persona.nombres,
    apellidos: persona.apellidos,
    fechaNacimiento: persona.fechaNacimiento,
    sexo: persona.sexo,
    zona: persona.zona,
    vectorBiometrico: vector,
    perfilDemo: perfil,
    confianza: 0.97,
    procesamiento: {
      ubicacion: 'LOCAL-BO',
      imagenAlmacenada: false,
      enviadaAExternos: false,
      bytesProcesados: imagen.size,
      duracionMs: Date.now() - inicio,
    },
  });
});

// ==================== Identidades robadas (semilla de ms-fraude) ====================

const TOTAL_IDENTIDADES = 20;
const INDICE_CERCANO = 7; // la identidad que se parece al perfil IDENTIDAD_ROBADA

export function identidadesRobadas() {
  return Array.from({ length: TOTAL_IDENTIDADES }, (_, i) => {
    const numero = i + 1;
    const vector =
      i === INDICE_CERCANO
        ? vectorCercano(vectorDePerfil('IDENTIDAD_ROBADA'), 'identidad-robada')
        : vectorBiometrico(`robada:${numero}`);
    const fecha = new Date(Date.UTC(2026, (i * 7) % 12, 1 + ((i * 11) % 27)));
    return {
      id: `b0000000-0000-4000-8000-${String(numero).padStart(12, '0')}`,
      denuncia: `DEN-2026-${String(100 + numero * 13).padStart(4, '0')}`,
      denunciadoEn: fecha.toISOString().slice(0, 10),
      vectorBiometrico: vector,
    };
  });
}

for (const ruta of ['/simuladores/identidades-robadas', '/fraude/identidades-robadas']) {
  ocrRouter.get(ruta, (_req: Request, res: Response) => {
    const identidades = identidadesRobadas();
    const referencia = vectorDePerfil('IDENTIDAD_ROBADA');
    const maxima = Math.max(...identidades.map((x) => similitudCoseno(x.vectorBiometrico, referencia)));
    res.json({
      dimension: DIMENSION_VECTOR,
      metrica: 'similitud coseno; los vectores tienen norma 1',
      umbralSugerido: 0.9,
      similitudMaximaPerfilIdentidadRobada: Number(maxima.toFixed(4)),
      identidades,
    });
  });
}
