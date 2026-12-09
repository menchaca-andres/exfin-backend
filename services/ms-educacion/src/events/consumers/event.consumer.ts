import { EducacionRepository } from '../../repositories/educacion.repository';
import { EducacionService } from '../../services/educacion.service';

export const sharedEducacionRepo = new EducacionRepository();
export const sharedEducacionService = new EducacionService(sharedEducacionRepo);

export async function startConsumers(): Promise<void> {
  await sharedEducacionRepo.ensureSeeded();
}
