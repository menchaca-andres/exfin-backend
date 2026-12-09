import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  EncryptedColumnTransformer,
  type CanalDesembolso,
  type NivelRiesgoFraude,
  type ResultadoScoring,
  type ShapContribution,
} from '@neolend/shared';

export type EstadoCredito =
  | 'PENDIENTE'
  | 'EN_REVISION_MANUAL'
  | 'APROBADO'
  | 'RECHAZADO'
  | 'REESTRUCTURADO';

export type BuroEstado = 'OK' | 'CACHE_FRESH' | 'CACHE_STALE' | 'FALLBACK_SIN_BURO';

export interface AlertaFraudeResumen {
  alertaId?: string;
  riesgo: NivelRiesgoFraude;
  motivos: string[];
  similitudBiometrica?: number;
}

export interface AcuerdoResumen {
  acuerdoId: string;
  tipo: 'ACUERDO_PAGO' | 'REESTRUCTURACION';
  gestorId: string;
  detalle: string;
  registradoEn: string;
}

@Entity({ name: 'credito_proyecciones' })
@Index('UQ_credito_proyecciones_solicitud', ['solicitudId'], { unique: true })
@Index('IDX_credito_proyecciones_estado', ['estado'])
@Index('IDX_credito_proyecciones_solicitante', ['solicitanteId'])
@Index('IDX_credito_proyecciones_fondo', ['fondoId'])
export class CreditoProyeccionEntity {
  @PrimaryColumn({ name: 'credito_id', type: 'uuid' })
  creditoId!: string;

  @Column({ name: 'solicitud_id', type: 'varchar', length: 120 })
  solicitudId!: string;

  @Column({ name: 'solicitante_id', type: 'varchar', length: 120 })
  solicitanteId!: string;

  @Column({
    name: 'nombre_solicitante',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  nombreSolicitante!: string | null;

  @Column({
    name: 'documento_solicitante',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  documentoSolicitante!: string | null;

  @Column({ name: 'documento_hash', type: 'varchar', length: 128, nullable: true })
  documentoHash!: string | null;

  @Column({ name: 'fondo_id', type: 'varchar', length: 80, default: 'fondo-andino-01' })
  fondoId!: string;

  @Column({
    name: 'monto_usd',
    type: 'numeric',
    precision: 12,
    scale: 2,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  montoUsd!: number;

  @Column({ name: 'plazo_meses', type: 'int' })
  plazoMeses!: number;

  @Column({
    name: 'tasa_anual_base',
    type: 'numeric',
    precision: 6,
    scale: 2,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  tasaAnualBase!: number;

  @Column({
    name: 'bonificacion_tasa',
    type: 'numeric',
    precision: 6,
    scale: 2,
    default: 0,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  bonificacionTasa!: number;

  @Column({
    name: 'tasa_anual_final',
    type: 'numeric',
    precision: 6,
    scale: 2,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  tasaAnualFinal!: number;

  @Column({ name: 'canal_desembolso', type: 'varchar', length: 24 })
  canalDesembolso!: CanalDesembolso;

  @Column({
    name: 'cuenta_destino',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  cuentaDestino!: string;

  @Column({ name: 'estado', type: 'varchar', length: 32 })
  estado!: EstadoCredito;

  @Column({ name: 'aprobacion_automatica', type: 'boolean', default: false })
  aprobacionAutomatica!: boolean;

  @Column({ name: 'requiere_revision_manual', type: 'boolean', default: false })
  requiereRevisionManual!: boolean;

  @Column({ name: 'motivos_escalamiento', type: 'jsonb', default: () => "'[]'::jsonb" })
  motivosEscalamiento!: string[];

  @Column({ name: 'puntaje_score', type: 'int' })
  puntajeScore!: number;

  @Column({
    name: 'probabilidad_incumplimiento',
    type: 'numeric',
    precision: 6,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | number | null) => (v === null || v === undefined ? null : Number(v)),
    },
  })
  probabilidadIncumplimiento!: number | null;

  @Column({ name: 'resultado_scoring', type: 'varchar', length: 32 })
  resultadoScoring!: ResultadoScoring;

  @Column({ name: 'buro_estado', type: 'varchar', length: 32, default: 'OK' })
  buroEstado!: BuroEstado;

  @Column({ name: 'modelo_version', type: 'varchar', length: 64, nullable: true })
  modeloVersion!: string | null;

  @Column({ name: 'shap_values', type: 'jsonb', default: () => "'[]'::jsonb" })
  shapValues!: ShapContribution[];

  @Column({ name: 'fuentes_resumen', type: 'jsonb', default: () => "'{}'::jsonb" })
  fuentesResumen!: Record<string, unknown>;

  @Column({ name: 'alerta_fraude', type: 'jsonb', nullable: true })
  alertaFraude!: AlertaFraudeResumen | null;

  @Column({ name: 'acuerdos_cobranza', type: 'jsonb', default: () => "'[]'::jsonb" })
  acuerdosCobranza!: AcuerdoResumen[];

  @Column({ name: 'motivo_rechazo', type: 'text', nullable: true })
  motivoRechazo!: string | null;

  @Column({ name: 'revisado_por', type: 'varchar', length: 120, nullable: true })
  revisadoPor!: string | null;

  @Column({ name: 'comentario_analista', type: 'text', nullable: true })
  comentarioAnalista!: string | null;

  @Column({ name: 'tiempo_total_ms', type: 'int', nullable: true })
  tiempoTotalMs!: number | null;

  @Column({ name: 'ultima_version', type: 'int', default: 0 })
  ultimaVersion!: number;

  @Column({ name: 'solicitud_iniciada_en', type: 'timestamptz' })
  solicitudIniciadaEn!: Date;

  @Column({ name: 'decidido_en', type: 'timestamptz', nullable: true })
  decididoEn!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
