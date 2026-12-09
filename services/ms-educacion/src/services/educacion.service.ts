import {
  AppError,
  TOPICS,
  type EducacionNivelPayload,
} from '@neolend/shared';
import { eventBus } from '../events/producers/event.producer';
import type { EducacionRepository } from '../repositories/educacion.repository';

const TOPE_BONIFICACION_TASA = 2.5;

export class EducacionService {
  constructor(private readonly repo: EducacionRepository) {}

  private calcularNivelYBonificacion(puntos: number): { nivel: number; bonificacionTasa: number } {
    if (puntos >= 400) return { nivel: 4, bonificacionTasa: Math.min(TOPE_BONIFICACION_TASA, 2.5) };
    if (puntos >= 250) return { nivel: 3, bonificacionTasa: Math.min(TOPE_BONIFICACION_TASA, 1.5) };
    if (puntos >= 100) return { nivel: 2, bonificacionTasa: Math.min(TOPE_BONIFICACION_TASA, 0.75) };
    return { nivel: 1, bonificacionTasa: 0 };
  }

  async obtenerEstadoUsuario(solicitanteId: string) {
    const [cursos, progreso] = await Promise.all([
      this.repo.findAllCursos(),
      this.repo.getOrCreateProgreso(solicitanteId),
    ]);

    return {
      topeBonificacionTasa: TOPE_BONIFICACION_TASA,
      progreso: {
        ...progreso,
        bonificacionTasa: Number(progreso.bonificacionTasa),
      },
      cursos: cursos.map((c) => ({
        ...c,
        completado: progreso.cursosCompletados.includes(c.id),
      })),
    };
  }

  async evaluarCuestionario(
    solicitanteId: string,
    cursoId: string,
    respuestas: number[],
  ) {
    const curso = await this.repo.findCursoById(cursoId);
    if (!curso) throw new AppError('CURSO_NOT_FOUND', 'Curso no encontrado', 404);

    let correctas = 0;
    curso.preguntas.forEach((p, idx) => {
      if (respuestas[idx] === p.respuestaCorrecta) correctas += 1;
    });

    const total = curso.preguntas.length;
    const aprobado = correctas === total;

    if (!aprobado) {
      return {
        aprobado: false,
        correctas,
        total,
        mensaje: `Obtuviste ${correctas}/${total} respuestas correctas. Revisa el material e inténtalo de nuevo para ganar ${curso.puntosOtorgados} pts.`,
      };
    }

    const progreso = await this.repo.getOrCreateProgreso(solicitanteId);
    const yaCompletado = progreso.cursosCompletados.includes(curso.id);

    if (!yaCompletado) {
      progreso.cursosCompletados = [...progreso.cursosCompletados, curso.id];
      progreso.puntos += curso.puntosOtorgados;
      if (!progreso.insignias.includes(curso.insignia)) {
        progreso.insignias = [...progreso.insignias, curso.insignia];
      }
      const calc = this.calcularNivelYBonificacion(progreso.puntos);
      progreso.nivel = calc.nivel;
      progreso.bonificacionTasa = calc.bonificacionTasa;
      await this.repo.saveProgreso(progreso);
    }

    const evPayload: EducacionNivelPayload = {
      solicitanteId,
      nivel: progreso.nivel,
      puntos: progreso.puntos,
      bonificacionTasa: Number(progreso.bonificacionTasa),
      cursosCompletados: progreso.cursosCompletados.length,
    };

    const envelope = await eventBus
      .publish(TOPICS.EDUCACION_NIVEL, evPayload, { key: solicitanteId })
      .catch(() => null);

    return {
      aprobado: true,
      correctas,
      total,
      eventoKafkaPublicado: Boolean(envelope),
      mensaje: yaCompletado
        ? `Curso repasado correctamente. Mantienes Nivel ${progreso.nivel} (-${Number(progreso.bonificacionTasa)}% tasa).`
        : `¡Curso aprobado! +${curso.puntosOtorgados} pts · Insignia "${curso.insignia}" · Nivel ${progreso.nivel} (-${Number(progreso.bonificacionTasa)}% en tasa).`,
      progreso: {
        ...progreso,
        bonificacionTasa: Number(progreso.bonificacionTasa),
      },
    };
  }
}
