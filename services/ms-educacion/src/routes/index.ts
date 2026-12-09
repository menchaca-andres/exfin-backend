import { Router } from 'express';
import { validateBody } from '@neolend/shared';
import { EducacionController } from '../controllers/educacion.controller';
import { getHealth } from '../controllers/health.controller';
import { sharedEducacionService } from '../events/consumers/event.consumer';
import { evaluarQuizSchema } from '../schemas/educacion.schema';

export const router = Router();

const educacionController = new EducacionController(sharedEducacionService);

router.get('/health', getHealth);
router.get('/progreso', educacionController.obtenerEstado);
router.post('/cursos/:id/evaluar', validateBody(evaluarQuizSchema), educacionController.evaluarQuiz);
