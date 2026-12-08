import type { UserRole } from '@neolend/shared';

export interface SeedUser {
  id: string;
  nombre: string;
  email: string;
  password: string;
  rol: UserRole;
  fondoId?: string;
}

export const SEED_USERS: SeedUser[] = [
  {
    id: 'usr-sol-001',
    nombre: 'Maria Quispe (Solicitante)',
    email: 'solicitante@neolend.io',
    password: 'neolend123',
    rol: 'SOLICITANTE',
  },
  {
    id: 'usr-ana-001',
    nombre: 'Carlos Mendez (Analista de Riesgo)',
    email: 'analista@neolend.io',
    password: 'neolend123',
    rol: 'ANALISTA',
  },
  {
    id: 'usr-cob-001',
    nombre: 'Lucia Rojas (Gestor de Cobranza)',
    email: 'cobranza@neolend.io',
    password: 'neolend123',
    rol: 'GESTOR_COBRANZA',
  },
  {
    id: 'usr-inv-001',
    nombre: 'Fondo Andino Ventures (Inversionista)',
    email: 'inversionista@neolend.io',
    password: 'neolend123',
    rol: 'INVERSIONISTA',
    fondoId: 'fondo-andino-01',
  },
  {
    id: 'usr-inv-002',
    nombre: 'Latam Credit Partners (Inversionista)',
    email: 'inversionista2@neolend.io',
    password: 'neolend123',
    rol: 'INVERSIONISTA',
    fondoId: 'fondo-latam-02',
  },
  {
    id: 'usr-reg-001',
    nombre: 'Auditor Superintendencia de Bancos',
    email: 'regulador@neolend.io',
    password: 'neolend123',
    rol: 'REGULADOR',
  },
  {
    id: 'usr-adm-001',
    nombre: 'Admin NeoLend',
    email: 'admin@neolend.io',
    password: 'neolend123',
    rol: 'ADMIN',
  },
];
