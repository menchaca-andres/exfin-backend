import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors';

export const USER_ROLES = [
  'SOLICITANTE',
  'ANALISTA',
  'GESTOR_COBRANZA',
  'INVERSIONISTA',
  'REGULADOR',
  'ADMIN',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface UserContext {
  userId: string;
  rol: UserRole;
  email?: string;
  fondoId?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Contexto del usuario que reenvía el gateway (X-User-Id, X-User-Rol, ...). */
      user?: UserContext;
    }
  }
}

/** Alias: todo Request de Express ya trae `user?`. */
export type AuthenticatedRequest = Request;

export const AUTH_HEADERS = {
  USER_ID: 'x-user-id',
  USER_ROL: 'x-user-rol',
  USER_EMAIL: 'x-user-email',
  FONDO_ID: 'x-fondo-id',
} as const;

export function extractUserContext(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const userId = req.header(AUTH_HEADERS.USER_ID);
  const rol = req.header(AUTH_HEADERS.USER_ROL) as UserRole | undefined;
  const email = req.header(AUTH_HEADERS.USER_EMAIL);
  const fondoId = req.header(AUTH_HEADERS.FONDO_ID);

  if (userId && rol && (USER_ROLES as readonly string[]).includes(rol)) {
    req.user = {
      userId,
      rol,
      email: email || undefined,
      fondoId: fondoId || undefined,
    };
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    next(new AppError('UNAUTHORIZED', 'Authentication context is required', 401));
    return;
  }
  next();
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('UNAUTHORIZED', 'Authentication context is required', 401));
      return;
    }
    if (!allowedRoles.includes(req.user.rol)) {
      next(
        new AppError('FORBIDDEN', 'Insufficient permissions for this resource', 403, {
          required: allowedRoles,
          current: req.user.rol,
        }),
      );
      return;
    }
    next();
  };
}
