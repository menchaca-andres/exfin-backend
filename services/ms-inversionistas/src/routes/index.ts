import { Router } from 'express';
import { getHealth } from '../controllers/health.controller';
import { InversionistasController } from '../controllers/inversionistas.controller';
import { sharedInversionistasService } from '../events/consumers/event.consumer';

export const router = Router();

const inversionistasController = new InversionistasController(sharedInversionistasService);

router.get('/health', getHealth);
router.get('/portal', inversionistasController.obtenerPortal);
router.get('/stream', inversionistasController.stream);
