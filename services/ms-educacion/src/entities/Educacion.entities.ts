import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface PreguntaQuiz {
  id: string;
  pregunta: string;
  opciones: string[];
  respuestaCorrecta: number;
}

@Entity({ name: 'cursos_educacion' })
export class CursoEducacionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  codigo!: string;

  @Column({ type: 'varchar', length: 140 })
  titulo!: string;

  @Column({ type: 'text' })
  descripcion!: string;

  @Column({ name: 'duracion_minutos', type: 'int', default: 5 })
  duracionMinutos!: number;

  @Column({ name: 'puntos_otorgados', type: 'int', default: 100 })
  puntosOtorgados!: number;

  @Column({ type: 'varchar', length: 80 })
  insignia!: string;

  @Column({ type: 'jsonb' })
  preguntas!: PreguntaQuiz[];

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn!: Date;
}

@Entity({ name: 'progreso_educacion' })
export class ProgresoEducacionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'solicitante_id', type: 'varchar', length: 100, unique: true })
  solicitanteId!: string;

  @Column({ type: 'int', default: 0 })
  puntos!: number;

  @Column({ type: 'int', default: 1 })
  nivel!: number;

  @Column({ name: 'bonificacion_tasa', type: 'numeric', precision: 5, scale: 2, default: 0 })
  bonificacionTasa!: number;

  @Column({ name: 'cursos_completados', type: 'jsonb', default: () => "'[]'" })
  cursosCompletados!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  insignias!: string[];

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn!: Date;
}
