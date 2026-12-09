import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SegmentoRiesgo = 'A_BAJO' | 'B_MEDIO' | 'C_ALTERNATIVO';
export type EstadoCarteraCredito = 'APROBADO' | 'DESEMBOLSADO' | 'AL_DIA' | 'EN_MORA' | 'CANCELADO';

@Entity({ name: 'cartera_inversionistas' })
export class CarteraInversionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'varchar', length: 100, unique: true })
  creditoId!: string;

  @Column({ name: 'fondo_id', type: 'varchar', length: 80 })
  fondoId!: string;

  @Column({ name: 'nombre_fondo', type: 'varchar', length: 120, default: 'Fondo Institucional Andes I' })
  nombreFondo!: string;

  @Column({ type: 'varchar', length: 30, default: 'B_MEDIO' })
  segmento!: SegmentoRiesgo;

  @Column({ name: 'monto_capital_usd', type: 'numeric', precision: 12, scale: 2 })
  montoCapitalUsd!: number;

  @Column({ name: 'saldo_vigente_usd', type: 'numeric', precision: 12, scale: 2 })
  saldoVigenteUsd!: number;

  @Column({ name: 'tasa_anual', type: 'numeric', precision: 6, scale: 2 })
  tasaAnual!: number;

  @Column({ name: 'plazo_meses', type: 'int', default: 6 })
  plazoMeses!: number;

  @Column({ type: 'varchar', length: 25, default: 'DESEMBOLSADO' })
  estado!: EstadoCarteraCredito;

  @Column({ name: 'dias_mora', type: 'int', default: 0 })
  diasMora!: number;

  @Column({ name: 'ingresos_cobrados_usd', type: 'numeric', precision: 12, scale: 2, default: 0 })
  ingresosCobradosUsd!: number;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn!: Date;
}
