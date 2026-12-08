import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'registros_auditoria' })
export class RegistroAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'int' })
  secuencia!: number;

  @Index({ unique: true })
  @Column({ name: 'event_id', type: 'varchar', length: 120 })
  eventId!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 64 })
  eventType!: string;

  @Index()
  @Column({ name: 'solicitud_id', type: 'varchar', length: 100 })
  solicitudId!: string;

  @Column({ name: 'credito_id', type: 'varchar', length: 100, nullable: true })
  creditoId!: string | null;

  @Column({ name: 'solicitante_id', type: 'varchar', length: 100 })
  solicitanteId!: string;

  @Column({ name: 'documento_hash', type: 'varchar', length: 64, nullable: true })
  documentoHash!: string | null;

  @Column({ name: 'modelo_version', type: 'varchar', length: 64, nullable: true })
  modeloVersion!: string | null;

  @Column({ name: 'modelo_slot', type: 'varchar', length: 16, nullable: true })
  modeloSlot!: string | null;

  @Column({ name: 'variables_entrada', type: 'jsonb', default: () => "'{}'" })
  variablesEntrada!: Record<string, unknown>;

  @Column({ name: 'pesos_modelo', type: 'jsonb', default: () => "'{}'" })
  pesosModelo!: Record<string, unknown>;

  @Column({ name: 'shap_values', type: 'jsonb', default: () => "'[]'" })
  shapValues!: unknown[];

  @Column({ type: 'double precision', nullable: true })
  puntaje!: number | null;

  @Column({ name: 'probabilidad_incumplimiento', type: 'double precision', nullable: true })
  probabilidadIncumplimiento!: number | null;

  @Column({ name: 'decision_final', type: 'varchar', length: 64 })
  decisionFinal!: string;

  @Column({ name: 'prev_hash', type: 'varchar', length: 64 })
  prevHash!: string;

  @Column({ name: 'record_hash', type: 'varchar', length: 64 })
  recordHash!: string;

  @Column({ name: 'firma_ed25519', type: 'text' })
  firmaEd25519!: string;

  @Column({ name: 'public_key_fingerprint', type: 'varchar', length: 64 })
  publicKeyFingerprint!: string;

  @Index()
  @Column({ name: 'periodo_mes', type: 'varchar', length: 7 })
  periodoMes!: string;

  @Column({ name: 'ocurrido_en', type: 'varchar', length: 40 })
  ocurridoEn!: string;

  @Column({ name: 'retencion_hasta', type: 'timestamptz' })
  retencionHasta!: Date;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;
}
