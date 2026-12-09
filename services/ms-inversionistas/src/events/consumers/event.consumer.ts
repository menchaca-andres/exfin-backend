import {
  TOPICS,
  type CobranzaCuotaVencidaPayload,
  type CobranzaPagoRegistradoPayload,
  type CreditoAprobadoPayload,
  type CreditoDesembolsadoPayload,
} from '@neolend/shared';
import { eventBus } from '../producers/event.producer';
import { InversionistasRepository } from '../../repositories/inversionistas.repository';
import { InversionistasService } from '../../services/inversionistas.service';

export const sharedInversionistasRepo = new InversionistasRepository();
export const sharedInversionistasService = new InversionistasService(sharedInversionistasRepo);

export async function startConsumers(): Promise<void> {
  await sharedInversionistasRepo.ensureSeeded();

  await eventBus.subscribe(
    'ms-inversionistas-group',
    [
      TOPICS.CREDITO_APROBADO,
      TOPICS.CREDITO_DESEMBOLSADO,
      TOPICS.COBRANZA_PAGO_REGISTRADO,
      TOPICS.COBRANZA_CUOTA_VENCIDA,
    ],
    async (envelope) => {
      switch (envelope.eventType) {
        case TOPICS.CREDITO_APROBADO:
          await sharedInversionistasService.onCreditoAprobado(
            envelope.payload as CreditoAprobadoPayload,
          );
          break;
        case TOPICS.CREDITO_DESEMBOLSADO:
          await sharedInversionistasService.onCreditoDesembolsado(
            envelope.payload as CreditoDesembolsadoPayload,
          );
          break;
        case TOPICS.COBRANZA_PAGO_REGISTRADO:
          await sharedInversionistasService.onPagoRegistrado(
            envelope.payload as CobranzaPagoRegistradoPayload,
          );
          break;
        case TOPICS.COBRANZA_CUOTA_VENCIDA:
          await sharedInversionistasService.onCuotaVencida(
            envelope.payload as CobranzaCuotaVencidaPayload,
          );
          break;
      }
    },
  );
}
