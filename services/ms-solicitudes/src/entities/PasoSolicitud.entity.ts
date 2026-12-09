import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Solicitud } from './Solicitud.entity';

export type NombrePaso =
  | 'DOCUMENTO_OCR'
  | 'VERIFICACION_FRAUDE'
  | 'SCORING'
  | 'DECISION_CREDITO';

export type EstadoPaso = 'COMPLETADO' | 'BLOQUEADO' | 'ERROR' | 'OMITIDO';

@Entity({ name: 'pasos_solicitud' })
export class PasoSolicitud {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'solicitud_id', type: 'uuid' })
  solicitudId!: string;

  @ManyToOne(() => Solicitud, (solicitud) => solicitud.pasos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'solicitud_id' })
  solicitud!: Solicitud;

  @Column({ type: 'int' })
  orden!: number;

  @Column({ type: 'varchar', length: 32 })
  paso!: NombrePaso;

  @Column({ type: 'varchar', length: 24 })
  estado!: EstadoPaso;

  @Column({ name: 'duracion_ms', type: 'int', default: 0 })
  duracionMs!: number;

  @Column({ type: 'jsonb', nullable: true })
  detalle!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;
}
