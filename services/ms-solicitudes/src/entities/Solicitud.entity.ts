import { Column, CreateDateColumn, Entity, Index, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { EncryptedColumnTransformer, type CanalDesembolso, type NivelRiesgoFraude } from '@neolend/shared';
import { PasoSolicitud } from './PasoSolicitud.entity';

export type EstadoSolicitud =
  | 'INICIADA'
  | 'EN_PROCESO'
  | 'BLOQUEADA_FRAUDE'
  | 'APROBADA_AUTOMATICA'
  | 'EN_REVISION_MANUAL'
  | 'RECHAZADA'
  | 'ERROR_INTEGRACION';

@Entity({ name: 'solicitudes' })
export class Solicitud {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'solicitante_id', type: 'varchar', length: 100 })
  solicitanteId!: string;

  @Index()
  @Column({ name: 'ci_hash', type: 'varchar', length: 64, nullable: true })
  ciHash!: string | null;

  @Column({
    name: 'ci_cifrado',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  ci!: string | null;

  @Column({
    name: 'nombre_completo_cifrado',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  nombreCompleto!: string | null;

  @Column({
    name: 'fecha_nacimiento_cifrada',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  fechaNacimiento!: string | null;

  @Column({
    name: 'documento_imagen_cifrada',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  documentoImagenBase64!: string;

  @Column({ name: 'documento_nombre_archivo', type: 'varchar', length: 180 })
  documentoNombreArchivo!: string;

  @Column({ name: 'monto_usd', type: 'double precision' })
  montoUsd!: number;

  @Column({ name: 'plazo_meses', type: 'int' })
  plazoMeses!: number;

  @Column({ name: 'canal_desembolso', type: 'varchar', length: 24, default: 'BILLETERA' })
  canalDesembolso!: CanalDesembolso;

  @Column({
    name: 'cuenta_destino_cifrada',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  cuentaDestino!: string;

  @Column({ name: 'dispositivo_id', type: 'varchar', length: 120 })
  dispositivoId!: string;

  @Column({ type: 'varchar', length: 32, default: 'INICIADA' })
  estado!: EstadoSolicitud;

  @Column({ name: 'fraude_riesgo', type: 'varchar', length: 16, nullable: true })
  fraudeRiesgo!: NivelRiesgoFraude | null;

  @Column({ name: 'fraude_alerta_id', type: 'varchar', length: 100, nullable: true })
  fraudeAlertaId!: string | null;

  @Column({ name: 'puntaje_score', type: 'double precision', nullable: true })
  puntajeScore!: number | null;

  @Column({ name: 'credito_id', type: 'varchar', length: 100, nullable: true })
  creditoId!: string | null;

  @Column({ name: 'decision_resumen', type: 'jsonb', nullable: true })
  decisionResumen!: Record<string, unknown> | null;

  @Column({ name: 'metadata_demografica', type: 'jsonb', nullable: true })
  metadataDemografica!: { sexo?: string; edad?: number; zona?: string } | null;

  @Column({ name: 'procesamiento_local', type: 'boolean', default: true })
  procesamientoLocal!: boolean;

  @Column({ name: 'tiempo_total_ms', type: 'int', nullable: true })
  tiempoTotalMs!: number | null;

  @Column({ name: 'cumple_sla_3min', type: 'boolean', nullable: true })
  cumpleSla3Min!: boolean | null;

  @OneToMany(() => PasoSolicitud, (paso) => paso.solicitud, { cascade: true })
  pasos!: PasoSolicitud[];

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn!: Date;
}
