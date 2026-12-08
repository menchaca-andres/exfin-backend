import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { EncryptedColumnTransformer, type NivelRiesgoFraude } from '@neolend/shared';

export type EstadoAlertaFraude = 'PENDIENTE' | 'CONFIRMADA' | 'DESCARTADA';

@Entity({ name: 'alertas_fraude' })
export class AlertaFraude {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'solicitud_id', type: 'varchar', length: 100 })
  solicitudId!: string;

  @Index()
  @Column({ name: 'ci_hash', type: 'varchar', length: 64 })
  ciHash!: string;

  @Column({
    name: 'ci_cifrado',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  ci!: string;

  @Column({ name: 'dispositivo_id', type: 'varchar', length: 120 })
  dispositivoId!: string;

  @Column({ type: 'varchar', length: 16 })
  riesgo!: NivelRiesgoFraude;

  @Column({ name: 'similitud_biometrica', type: 'double precision', default: 0 })
  similitudBiometrica!: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  motivos!: string[];

  @Column({ type: 'varchar', length: 24, default: 'PENDIENTE' })
  estado!: EstadoAlertaFraude;

  @Column({ name: 'revisado_por', type: 'varchar', length: 100, nullable: true })
  revisadoPor!: string | null;

  @Column({ name: 'comentario_revision', type: 'text', nullable: true })
  comentarioRevision!: string | null;

  @Column({ name: 'revisado_en', type: 'timestamptz', nullable: true })
  revisadoEn!: Date | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn!: Date;
}
