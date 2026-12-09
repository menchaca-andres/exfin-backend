import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AUTH_HEADERS, AppError, INTERNAL_KEY_HEADER, type UserRole } from '@neolend/shared';

export interface JwtPayload {
  sub: string;
  email: string;
  nombre: string;
  rol: UserRole;
  fondoId?: string;
  perfilDemo?: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'neolend-jwt-super-secret-dev-key-2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): JwtPayload {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    throw new AppError('INVALID_TOKEN', 'Invalid or expired authentication token', 401);
  }
}

export function authenticateGateway(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  // Strip spoofing headers from untrusted clients
  delete req.headers[AUTH_HEADERS.USER_ID];
  delete req.headers[AUTH_HEADERS.USER_ROL];
  delete req.headers[AUTH_HEADERS.USER_EMAIL];
  delete req.headers[AUTH_HEADERS.FONDO_ID];
  delete req.headers[INTERNAL_KEY_HEADER];

  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;

  let token: string | undefined;
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (queryToken) {
    // Supports SSE (EventSource) where custom Authorization headers are not available
    token = queryToken;
  }

  if (!token) {
    next(new AppError('UNAUTHORIZED', 'Missing Bearer token', 401));
    return;
  }

  try {
    const decoded = verifyToken(token);
    req.headers[AUTH_HEADERS.USER_ID] = decoded.sub;
    req.headers[AUTH_HEADERS.USER_ROL] = decoded.rol;
    req.headers[AUTH_HEADERS.USER_EMAIL] = decoded.email;
    if (decoded.fondoId) {
      req.headers[AUTH_HEADERS.FONDO_ID] = decoded.fondoId;
    }
    next();
  } catch (err) {
    next(err);
  }
}
