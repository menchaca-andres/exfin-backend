export interface DemoProfile {
  key: 'buen_pagador' | 'sin_historial' | 'moroso' | 'identidad_robada' | 'monto_alto';
  ci: string;
  nombre: string;
  fechaNacimiento: string;
  sexo: 'F' | 'M';
  zona: string;
  vectorBiometrico: number[];
}

export const DEMO_PROFILES: DemoProfile[] = [
  {
    key: 'buen_pagador',
    ci: '6012345',
    nombre: 'Maria Quispe Mamani',
    fechaNacimiento: '1993-05-14',
    sexo: 'F',
    zona: 'La Paz - Zona Sur',
    vectorBiometrico: [0.12, 0.85, 0.33, 0.71, 0.44, 0.62, 0.19, 0.91],
  },
  {
    key: 'sin_historial',
    ci: '7045678',
    nombre: 'Diego Vargas Flores',
    fechaNacimiento: '1999-11-22',
    sexo: 'M',
    zona: 'Santa Cruz - Plan 3000',
    vectorBiometrico: [0.24, 0.41, 0.77, 0.15, 0.68, 0.53, 0.82, 0.29],
  },
  {
    key: 'moroso',
    ci: '8098765',
    nombre: 'Roberto Choque Nina',
    fechaNacimiento: '1986-02-09',
    sexo: 'M',
    zona: 'Cochabamba - Cercado',
    vectorBiometrico: [0.61, 0.22, 0.48, 0.89, 0.13, 0.74, 0.36, 0.51],
  },
  {
    key: 'identidad_robada',
    ci: '9011223',
    nombre: 'Identidad Comprometida Test',
    fechaNacimiento: '1990-08-30',
    sexo: 'F',
    zona: 'El Alto - Distrito 1',
    vectorBiometrico: [0.99, 0.01, 0.98, 0.02, 0.97, 0.03, 0.96, 0.04],
  },
  {
    key: 'monto_alto',
    ci: '5033445',
    nombre: 'Valeria Mendoza Ortiz',
    fechaNacimiento: '1988-07-18',
    sexo: 'F',
    zona: 'Santa Cruz - Equipetrol',
    vectorBiometrico: [0.45, 0.67, 0.21, 0.58, 0.79, 0.34, 0.63, 0.48],
  },
];
