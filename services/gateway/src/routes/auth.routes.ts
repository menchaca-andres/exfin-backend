import { Router } from 'express';
import { z } from 'zod';
import { AppError, validateBody } from '@neolend/shared';
import { SEED_USERS } from '../config/seedUsers';
import { signToken, verifyToken } from '../middleware/auth.middleware';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const authRouter = Router();

authRouter.post('/login', validateBody(loginSchema), (req, res, next) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const user = SEED_USERS.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password,
  );

  if (!user) {
    next(new AppError('INVALID_CREDENTIALS', 'Invalid email or password', 401));
    return;
  }

  const token = signToken({
    sub: user.id,
    email: user.email,
    nombre: user.nombre,
    rol: user.rol,
    fondoId: user.fondoId,
    perfilDemo: user.perfilDemo,
  });

  res.json({
    token,
    user: {
      id: user.id,
      nombre: user.nombre,
      email: user.email,
      rol: user.rol,
      fondoId: user.fondoId,
      perfilDemo: user.perfilDemo,
    },
  });
});

authRouter.get('/me', (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    next(new AppError('UNAUTHORIZED', 'Missing Bearer token', 401));
    return;
  }
  try {
    const decoded = verifyToken(authHeader.slice(7).trim());
    res.json({
      user: {
        id: decoded.sub,
        nombre: decoded.nombre,
        email: decoded.email,
        rol: decoded.rol,
        fondoId: decoded.fondoId,
        perfilDemo: decoded.perfilDemo,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/seed-users', (_req, res) => {
  res.json({
    users: SEED_USERS.map(({ id, nombre, email, rol, fondoId, perfilDemo }) => ({
      id,
      nombre,
      email,
      rol,
      fondoId,
      perfilDemo,
    })),
  });
});
