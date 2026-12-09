import type { UserRole } from './auth';

/**
 * Catálogo fijo de la demo. Todos los ids son uuid fijos: se pueden guardar en columnas `uuid`.
 * El solicitanteId de todos los servicios es el X-User-Id del usuario logueado (= UsuarioDemo.id).
 */

// ==================== Perfiles de solicitantes ====================

export const PERFILES_DEMO = [
  'BUEN_PAGADOR',
  'SIN_HISTORIAL',
  'MOROSO',
  'IDENTIDAD_ROBADA',
  'MONTO_ALTO',
] as const;

export type PerfilDemo = (typeof PERFILES_DEMO)[number];

export interface PerfilSolicitante {
  perfil: PerfilDemo;
  documento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  sexo: 'F' | 'M';
  zona: string;
  /** Monto sugerido para la demo, en USD. */
  montoSugerido: number;
  plazoSugeridoMeses: number;
  resultadoEsperado: string;
}

export const PERFILES_SOLICITANTE: Record<PerfilDemo, PerfilSolicitante> = {
  BUEN_PAGADOR: {
    perfil: 'BUEN_PAGADOR',
    documento: '4789123',
    nombres: 'María',
    apellidos: 'Quispe Mamani',
    fechaNacimiento: '1993-05-14',
    sexo: 'F',
    zona: 'La Paz - Zona Sur',
    montoSugerido: 300,
    plazoSugeridoMeses: 6,
    resultadoEsperado: 'Aprobación automática hasta 500 USD',
  },
  SIN_HISTORIAL: {
    perfil: 'SIN_HISTORIAL',
    documento: '9012345',
    nombres: 'Diego',
    apellidos: 'Vargas Flores',
    fechaNacimiento: '1999-11-22',
    sexo: 'M',
    zona: 'Santa Cruz - Plan 3000',
    montoSugerido: 150,
    plazoSugeridoMeses: 3,
    resultadoEsperado: 'Aprueba con puntaje medio gracias a las fuentes alternativas',
  },
  MOROSO: {
    perfil: 'MOROSO',
    documento: '5566778',
    nombres: 'Roberto',
    apellidos: 'Choque Nina',
    fechaNacimiento: '1986-02-09',
    sexo: 'M',
    zona: 'Cochabamba - Cercado',
    montoSugerido: 400,
    plazoSugeridoMeses: 12,
    resultadoEsperado: 'Rechazo',
  },
  IDENTIDAD_ROBADA: {
    perfil: 'IDENTIDAD_ROBADA',
    documento: '6677889',
    nombres: 'Lucía',
    apellidos: 'Condori Apaza',
    fechaNacimiento: '1990-08-30',
    sexo: 'F',
    zona: 'El Alto - Distrito 1',
    montoSugerido: 450,
    plazoSugeridoMeses: 6,
    resultadoEsperado: 'Fraude alto, bloqueado',
  },
  MONTO_ALTO: {
    perfil: 'MONTO_ALTO',
    documento: '3344556',
    nombres: 'Valeria',
    apellidos: 'Mendoza Ortiz',
    fechaNacimiento: '1988-07-18',
    sexo: 'F',
    zona: 'Santa Cruz - Equipetrol',
    montoSugerido: 2500,
    plazoSugeridoMeses: 18,
    resultadoEsperado: 'Más de 500 USD, va a revisión manual',
  },
};

export function perfilPorDocumento(documento: string): PerfilSolicitante | undefined {
  const limpio = documento.trim();
  return Object.values(PERFILES_SOLICITANTE).find((p) => p.documento === limpio);
}

// ==================== Fondos de inversión ====================

export interface FondoDemo {
  id: string;
  nombre: string;
  usuarioId: string;
}

export const FONDOS_DEMO: FondoDemo[] = [
  {
    id: 'f0000000-0000-4000-8000-000000000001',
    nombre: 'Fondo Andino Ventures',
    usuarioId: 'a1000000-0000-4000-8000-000000000004',
  },
  {
    id: 'f0000000-0000-4000-8000-000000000002',
    nombre: 'Latam Credit Partners',
    usuarioId: 'a1000000-0000-4000-8000-000000000007',
  },
  {
    id: 'f0000000-0000-4000-8000-000000000003',
    nombre: 'Fondo Inclusión Pyme Bolivia',
    usuarioId: 'a1000000-0000-4000-8000-000000000008',
  },
];

// ==================== Cursos de educación financiera ====================

export interface CursoDemo {
  id: string;
  titulo: string;
  puntos: number;
  insignia: string;
}

export const CURSOS_DEMO: CursoDemo[] = [
  {
    id: 'c0000000-0000-4000-8000-000000000001',
    titulo: 'Presupuesto personal en 10 minutos',
    puntos: 100,
    insignia: 'PRESUPUESTO',
  },
  {
    id: 'c0000000-0000-4000-8000-000000000002',
    titulo: 'Ahorro y fondo de emergencia',
    puntos: 150,
    insignia: 'AHORRADOR',
  },
  {
    id: 'c0000000-0000-4000-8000-000000000003',
    titulo: 'Crédito responsable: tasas, cuotas y mora',
    puntos: 200,
    insignia: 'CREDITO_RESPONSABLE',
  },
];

// ==================== Usuarios de la demo ====================

export const PASSWORD_DEMO = 'neolend123';

export interface UsuarioDemo {
  id: string;
  nombre: string;
  email: string;
  password: string;
  rol: UserRole;
  fondoId?: string;
  perfilDemo?: PerfilDemo;
}

export const USUARIOS_DEMO: UsuarioDemo[] = [
  // Un usuario por rol
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    nombre: 'Solicitante Demo',
    email: 'solicitante@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000002',
    nombre: 'Carlos Méndez (Analista de Riesgo)',
    email: 'analista@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'ANALISTA',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000003',
    nombre: 'Lucía Rojas (Gestora de Cobranza)',
    email: 'cobranza@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'GESTOR_COBRANZA',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000004',
    nombre: 'Fondo Andino Ventures (Inversionista)',
    email: 'inversionista@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'INVERSIONISTA',
    fondoId: 'f0000000-0000-4000-8000-000000000001',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000005',
    nombre: 'Auditor Superintendencia de Bancos',
    email: 'regulador@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'REGULADOR',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000006',
    nombre: 'Admin NeoLend',
    email: 'admin@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'ADMIN',
  },
  // Los otros dos inversionistas, uno por fondo
  {
    id: 'a1000000-0000-4000-8000-000000000007',
    nombre: 'Latam Credit Partners (Inversionista)',
    email: 'inversionista2@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'INVERSIONISTA',
    fondoId: 'f0000000-0000-4000-8000-000000000002',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000008',
    nombre: 'Fondo Inclusión Pyme Bolivia (Inversionista)',
    email: 'inversionista3@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'INVERSIONISTA',
    fondoId: 'f0000000-0000-4000-8000-000000000003',
  },
  // Un SOLICITANTE por perfil de la demo
  {
    id: 'a2000000-0000-4000-8000-000000000001',
    nombre: 'María Quispe Mamani (Buen pagador)',
    email: 'buenpagador@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
    perfilDemo: 'BUEN_PAGADOR',
  },
  {
    id: 'a2000000-0000-4000-8000-000000000002',
    nombre: 'Diego Vargas Flores (Sin historial)',
    email: 'sinhistorial@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
    perfilDemo: 'SIN_HISTORIAL',
  },
  {
    id: 'a2000000-0000-4000-8000-000000000003',
    nombre: 'Roberto Choque Nina (Moroso)',
    email: 'moroso@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
    perfilDemo: 'MOROSO',
  },
  {
    id: 'a2000000-0000-4000-8000-000000000004',
    nombre: 'Lucía Condori Apaza (Identidad robada)',
    email: 'identidadrobada@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
    perfilDemo: 'IDENTIDAD_ROBADA',
  },
  {
    id: 'a2000000-0000-4000-8000-000000000005',
    nombre: 'Valeria Mendoza Ortiz (Monto alto)',
    email: 'montoalto@neolend.io',
    password: PASSWORD_DEMO,
    rol: 'SOLICITANTE',
    perfilDemo: 'MONTO_ALTO',
  },
];

// ==================== Segmentos ====================

export type Segmento = 'MICRO' | 'PEQUENO' | 'MEDIANO';

/** MICRO hasta 200 USD, PEQUENO hasta 500 USD, MEDIANO más de 500 USD. Lo aplica ms-creditos al aprobar. */
export function segmentoPorMonto(montoUsd: number): Segmento {
  if (montoUsd <= 200) return 'MICRO';
  if (montoUsd <= 500) return 'PEQUENO';
  return 'MEDIANO';
}

/** Límite de aprobación automática, en USD. */
export const LIMITE_APROBACION_AUTOMATICA_USD = 500;
