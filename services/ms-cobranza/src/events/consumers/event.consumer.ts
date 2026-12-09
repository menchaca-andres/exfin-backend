import { TOPICS, type CreditoDesembolsadoPayload } from '@neolend/shared';
import { eventBus } from '../producers/event.producer';
import { CobranzaRepository } from '../../repositories/cobranza.repository';
import { CobranzaService } from '../../services/cobranza.service';

export const sharedCobranzaRepo = new CobranzaRepository();
export const sharedCobranzaService = new CobranzaService(sharedCobranzaRepo);

export async function startConsumers(): Promise<void> {
  await sharedCobranzaService.ensureSeeded();

  await eventBus.subscribe<CreditoDesembolsadoPayload>(
    'ms-cobranza-group',
    [TOPICS.CREDITO_DESEMBOLSADO],
    async (envelope) => {
      await sharedCobranzaService.generarPlanDesdeDesembolso(envelope.payload);
      console.log(
        `[ms-cobranza] Plan de cuotas generado para credito ${envelope.payload.creditoId}`,
      );
    },
  );
}
