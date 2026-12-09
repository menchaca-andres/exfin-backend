import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EncryptedColumnTransformer } from '@neolend/shared';

export type EstadoCuota = 'PENDIENTE' | 'PAGADA' | 'EN_MORA' | 'REESTRUCTURADA';
export type CanalRecordatorio = 'WHATSAPP' | 'SMS' | 'EMAIL';
export type TipoRecordatorio = 'PREVENTIVO_3D' | 'DIA_VENCIMIENTO' | 'MORA';

@Entity({ name: 'cuotas_cobranza' })
export class CuotaCobranzaEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'varchar', length: 100 })
  creditoId!: string;

  @Column({ name: 'solicitante_id', type: 'varchar', length: 100 })
  solicitanteId!: string;

  @Column({
    name: 'contacto_cliente',
    type: 'text',
    transformer: EncryptedColumnTransformer,
    default: 'cliente@neolend.bo',
  })
  contactoCliente!: string;

  @Column({ name: 'canal_preferido', type: 'varchar', length: 20, default: 'WHATSAPP' })
  canalPreferido!: CanalRecordatorio;

  @Column({ name: 'numero_cuota', type: 'int' })
  numeroCuota!: number;

  @Column({ name: 'total_cuotas', type: 'int' })
  totalCuotas!: number;

  @Column({ name: 'monto_cuota_usd', type: 'numeric', precision: 12, scale: 2 })
  montoCuotaUsd!: number;

  @Column({ name: 'saldo_credito_usd', type: 'numeric', precision: 12, scale: 2 })
  saldoCreditoUsd!: number;

  @Column({ name: 'fecha_vencimiento', type: 'timestamptz' })
  fechaVencimiento!: Date;

  @Column({ type: 'varchar', length: 25, default: 'PENDIENTE' })
  estado!: EstadoCuota;

  @Column({ name: 'dias_mora', type: 'int', default: 0 })
  diasMora!: number;

  @Column({ name: 'reportado_buro', type: 'boolean', default: false })
  reportadoBuro!: boolean;

  @Column({ name: 'pagada_en', type: 'timestamptz', nullable: true })
  pagadaEn!: Date | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn!: Date;
}

@Entity({ name: 'recordatorios_cobranza' })
export class RecordatorioCobranzaEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'varchar', length: 100 })
  creditoId!: string;

  @Column({ name: 'cuota_id', type: 'varchar', length: 100 })
  cuotaId!: string;

  @Column({ type: 'varchar', length: 30 })
  tipo!: TipoRecordatorio;

  @Column({ type: 'varchar', length: 20 })
  canal!: CanalRecordatorio;

  @Column({ type: 'text' })
  mensaje!: string;

  @Column({ type: 'varchar', length: 20, default: 'ENVIADO' })
  estado!: string;

  @CreateDateColumn({ name: 'enviado_en', type: 'timestamptz' })
  enviadoEn!: Date;
}

@Entity({ name: 'acuerdos_cobranza' })
export class AcuerdoPagoEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'varchar', length: 100 })
  creditoId!: string;

  @Column({ type: 'varchar', length: 30 })
  tipo!: 'ACUERDO_PAGO' | 'REESTRUCTURACION';

  @Column({ name: 'gestor_id', type: 'varchar', length: 100 })
  gestorId!: string;

  @Column({ name: 'nuevo_plazo_meses', type: 'int' })
  nuevoPlazoMeses!: number;

  @Column({ name: 'nueva_tasa_anual', type: 'numeric', precision: 6, scale: 2 })
  nuevaTasaAnual!: number;

  @Column({ type: 'text' })
  detalle!: string;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn!: Date;
}
