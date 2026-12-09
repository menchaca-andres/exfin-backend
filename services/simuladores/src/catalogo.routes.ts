import { Router, type Request, type Response } from 'express';
import { PERFILES_SOLICITANTE, USUARIOS_DEMO } from '@neolend/shared';

/** Perfiles de la demo, para el selector del frontend. */
export const catalogoRouter = Router();

function perfiles() {
  return Object.values(PERFILES_SOLICITANTE).map((p) => ({
    ...p,
    usuario: USUARIOS_DEMO.find((u) => u.perfilDemo === p.perfil)?.email ?? null,
  }));
}

for (const ruta of ['/simuladores/perfiles', '/perfiles', '/profiles']) {
  catalogoRouter.get(ruta, (_req: Request, res: Response) => {
    res.json({ perfiles: perfiles() });
  });
}
