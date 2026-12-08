import { Router } from 'express';
import { validateBody } from '@neolend/shared';
import { CobranzaController } from '../controllers/cobranza.controller';
import { getHealth } from '../controllers/health.controller';
import { sharedCobranzaService } from '../events/consumers/event.consumer';
import { acuerdoCobranzaSchema, adelantarRelojSchema } from '../schemas/cobranza.schema';

export const router = Router();

const cobranzaController = new CobranzaController(sharedCobranzaService);

router.get('/health', getHealth);
router.get('/resumen', cobranzaController.resumen);
router.post('/reloj/adelantar', validateBody(adelantarRelojSchema), cobranzaController.adelantarReloj);
router.post('/cuotas/:id/pagar', cobranzaController.registrarPago);
router.post('/acuerdos', validateBody(acuerdoCobranzaSchema), cobranzaController.crearAcuerdo);
