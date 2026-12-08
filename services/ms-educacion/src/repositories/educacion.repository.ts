import { randomUUID } from 'node:crypto';
import { AppDataSource } from '../config/dataSource';
import {
  CursoEducacionEntity,
  ProgresoEducacionEntity,
} from '../entities/Educacion.entities';

const SEED_CURSOS: Array<Omit<CursoEducacionEntity, 'id' | 'creadoEn'>> = [
  {
    codigo: 'EDU-01',
    titulo: 'Presupuesto Inteligente y Capacidad de Pago',
    descripcion: 'Aprende a distribuir tus ingresos mensuales (regla 50/30/20) y calcular tu cuota máxima saludable.',
    duracionMinutos: 4,
    puntosOtorgados: 100,
    insignia: 'Planificador Consciente',
    preguntas: [
      {
        id: 'p1',
        pregunta: '¿Qué porcentaje máximo de tus ingresos mensuales se recomienda destinar al pago de deudas?',
        opciones: ['Hasta 30% - 35%', 'El 80% del ingreso bruto', 'Más del 60%'],
        respuestaCorrecta: 0,
      },
      {
        id: 'p2',
        pregunta: '¿Qué beneficio tiene mantener un fondo de emergencia equivalente a 3 meses de gastos?',
        opciones: ['Evita caer en mora ante imprevistos', 'Aumenta la tasa de interés', 'Elimina el capital del préstamo'],
        respuestaCorrecta: 0,
      },
    ],
  },
  {
    codigo: 'EDU-02',
    titulo: 'Construcción de Historial Crediticio Alternativo',
    descripcion: 'Descubre cómo el pago puntual de servicios básicos, billeteras digitales y recargas fortalece tu score.',
    duracionMinutos: 5,
    puntosOtorgados: 150,
    insignia: 'Pagador Puntual',
    preguntas: [
      {
        id: 'p1',
        pregunta: '¿Qué hábito impacta más positivamente en tu puntaje crediticio alternativo?',
        opciones: ['Pagar servicios públicos y cuotas antes del vencimiento', 'Solicitar 5 créditos el mismo día', 'Dejar vencer facturas pequeñas'],
        respuestaCorrecta: 0,
      },
      {
        id: 'p2',
        pregunta: 'Si enfrentas una dificultad temporal de liquidez, ¿cuál es la mejor acción?',
        opciones: ['Solicitar un acuerdo de pago antes de superar 30 días de mora', 'Ignorar los recordatorios', 'Cambiar de número telefónico'],
        respuestaCorrecta: 0,
      },
    ],
  },
  {
    codigo: 'EDU-03',
    titulo: 'Tasa Efectiva, Amortización y Uso Productivo del Crédito',
    descripcion: 'Comprende cómo se calculan los intereses sobre saldo y cómo invertir un microcrédito en capital de trabajo.',
    duracionMinutos: 6,
    puntosOtorgados: 200,
    insignia: 'Estratega Financiero',
    preguntas: [
      {
        id: 'p1',
        pregunta: '¿Qué ocurre cuando adelantas pagos a capital en un préstamo amortizable?',
        opciones: ['Disminuye el saldo y pagas menos intereses totales', 'Se duplica el plazo', 'Se bloquea tu billetera'],
        respuestaCorrecta: 0,
      },
      {
        id: 'p2',
        pregunta: '¿Cuál es el destino más saludable para un microcrédito digital?',
        opciones: ['Inventario o herramientas que generen retorno', 'Gastos impulsivos sin presupuesto', 'Pagar otro préstamo de mayor tasa sin plan'],
        respuestaCorrecta: 0,
      },
    ],
  },
];

export class EducacionRepository {
  private memCursos: CursoEducacionEntity[] = [];
  private memProgreso = new Map<string, ProgresoEducacionEntity>();

  private get cursosRepo() {
    return AppDataSource.getRepository(CursoEducacionEntity);
  }
  private get progresoRepo() {
    return AppDataSource.getRepository(ProgresoEducacionEntity);
  }

  async ensureSeeded(): Promise<void> {
    if (!AppDataSource.isInitialized) {
      if (this.memCursos.length === 0) {
        const now = new Date();
        this.memCursos = SEED_CURSOS.map((c) => ({
          ...c,
          id: randomUUID(),
          creadoEn: now,
        }));
      }
      return;
    }

    const count = await this.cursosRepo.count();
    if (count === 0) {
      await this.cursosRepo.save(this.cursosRepo.create(SEED_CURSOS));
    }
  }

  async findAllCursos(): Promise<CursoEducacionEntity[]> {
    await this.ensureSeeded();
    if (!AppDataSource.isInitialized) {
      return [...this.memCursos];
    }
    return this.cursosRepo.find({ order: { codigo: 'ASC' } });
  }

  async findCursoById(id: string): Promise<CursoEducacionEntity | null> {
    await this.ensureSeeded();
    if (!AppDataSource.isInitialized) {
      return this.memCursos.find((c) => c.id === id) ?? null;
    }
    return this.cursosRepo.findOne({ where: { id } });
  }

  async getOrCreateProgreso(solicitanteId: string): Promise<ProgresoEducacionEntity> {
    if (!AppDataSource.isInitialized) {
      const existing = this.memProgreso.get(solicitanteId);
      if (existing) return existing;
      const created: ProgresoEducacionEntity = {
        id: randomUUID(),
        solicitanteId,
        puntos: 0,
        nivel: 1,
        bonificacionTasa: 0,
        cursosCompletados: [],
        insignias: [],
        actualizadoEn: new Date(),
      };
      this.memProgreso.set(solicitanteId, created);
      return created;
    }

    let progreso = await this.progresoRepo.findOne({ where: { solicitanteId } });
    if (!progreso) {
      progreso = await this.progresoRepo.save(
        this.progresoRepo.create({
          solicitanteId,
          puntos: 0,
          nivel: 1,
          bonificacionTasa: 0,
          cursosCompletados: [],
          insignias: [],
        }),
      );
    }
    return progreso;
  }

  async saveProgreso(progreso: ProgresoEducacionEntity): Promise<ProgresoEducacionEntity> {
    progreso.actualizadoEn = new Date();
    if (!AppDataSource.isInitialized) {
      this.memProgreso.set(progreso.solicitanteId, progreso);
      return progreso;
    }
    return this.progresoRepo.save(progreso);
  }
}
