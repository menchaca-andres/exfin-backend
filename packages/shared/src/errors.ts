import type { NextFunction, Request, Response } from 'express';

export interface ErrorResponseBody {
  code: string;
  message: string;
  details: unknown;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: unknown;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    details: unknown = null,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, res: Response): void {
  const body: ErrorResponseBody = {
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
    details: null,
  };
  res.status(404).json(body);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const body: ErrorResponseBody = {
      code: err.code,
      message: err.message,
      details: err.details,
    };
    res.status(err.statusCode).json(body);
    return;
  }

  const message =
    err instanceof Error ? err.message : 'Unexpected internal server error';

  console.error('[ErrorHandler]', err);

  const body: ErrorResponseBody = {
    code: 'INTERNAL_ERROR',
    message,
    details: null,
  };
  res.status(500).json(body);
}
