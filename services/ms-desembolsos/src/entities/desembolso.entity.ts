import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EncryptedColumnTransformer, type CanalDesembolso } from '@neolend/shared';
import { DesembolsoIntentoEntity } from './desembolsoIntento.entity';

export type EstadoDesembolso =
  | 'PENDIENTE'
  | 'PROCESANDO'
  | 'DESEMBOLSADO'
  | 'FALLIDO'
  | 'REQUIERE_CAMBIO_CANAL';

@Entity({ name: 'desembolsos' })
@Index('UQ_desembolsos_referencia_unica', ['referenciaUnica'], { unique: true })
@Index('IDX_desembolsos_credito_id', ['creditoId'])
@Index('IDX_desembolsos_solicitante_id', ['solicitanteId'])
@Index('IDX_desembolsos_estado', ['estado'])
export class DesembolsoEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'uuid' })
  creditoId!: string;

  @Column({ name: 'solicitud_id', type: 'varchar', length: 120 })
  solicitudId!: string;

  @Column({ name: 'solicitante_id', type: 'varchar', length: 120 })
  solicitanteId!: string;

  @Column({ name: 'fondo_id', type: 'varchar', length: 80, default: 'fondo-andino-01' })
  fondoId!: string;

  @Column({ name: 'referencia_unica', type: 'varchar', length: 160 })
  referenciaUnica!: string;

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

  @Column({ name: 'canal', type: 'varchar', length: 24 })
  canal!: CanalDesembolso;

  @Column({
    name: 'cuenta_destino',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  cuentaDestino!: string;

  @Column({ name: 'estado', type: 'varchar', length: 32, default: 'PENDIENTE' })
  estado!: EstadoDesembolso;

  @Column({ name: 'intentos', type: 'int', default: 0 })
  intentos!: number;

  @Column({ name: 'max_intentos', type: 'int', default: 3 })
  maxIntentos!: number;

  @Column({ name: 'ultimo_error', type: 'text', nullable: true })
  ultimoError!: string | null;

  @Column({
    name: 'codigo_retiro',
    type: 'text',
    nullable: true,
    transformer: EncryptedColumnTransformer,
  })
  codigoRetiro!: string | null;

  @Column({ name: 'codigo_vence_en', type: 'timestamptz', nullable: true })
  codigoVenceEn!: Date | null;

  @Column({ name: 'proveedor_referencia', type: 'varchar', length: 160, nullable: true })
  proveedorReferencia!: string | null;

  @Column({ name: 'canales_alternativos', type: 'jsonb', default: () => "'[]'::jsonb" })
  canalesAlternativos!: CanalDesembolso[];

  @Column({ name: 'desembolsado_en', type: 'timestamptz', nullable: true })
  desembolsadoEn!: Date | null;

  @OneToMany(() => DesembolsoIntentoEntity, (intento) => intento.desembolso)
  historialIntentos?: DesembolsoIntentoEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
