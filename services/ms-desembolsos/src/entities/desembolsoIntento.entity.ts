import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { CanalDesembolso } from '@neolend/shared';
import { DesembolsoEntity } from './desembolso.entity';

@Entity({ name: 'desembolso_intentos' })
@Index('IDX_desembolso_intentos_desembolso', ['desembolsoId', 'numeroIntento'])
export class DesembolsoIntentoEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'desembolso_id', type: 'uuid' })
  desembolsoId!: string;

  @ManyToOne(() => DesembolsoEntity, (d) => d.historialIntentos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'desembolso_id' })
  desembolso!: DesembolsoEntity;

  @Column({ name: 'numero_intento', type: 'int' })
  numeroIntento!: number;

  @Column({ name: 'canal', type: 'varchar', length: 24 })
  canal!: CanalDesembolso;

  @Column({ name: 'cuenta_destino_enmascarada', type: 'varchar', length: 64 })
  cuentaDestinoEnmascarada!: string;

  @Column({ name: 'exitoso', type: 'boolean' })
  exitoso!: boolean;

  @Column({ name: 'backoff_ms', type: 'int', default: 0 })
  backoffMs!: number;

  @Column({ name: 'codigo_respuesta', type: 'varchar', length: 64, nullable: true })
  codigoRespuesta!: string | null;

  @Column({ name: 'mensaje_error', type: 'text', nullable: true })
  mensajeError!: string | null;

  @Column({ name: 'proveedor_referencia', type: 'varchar', length: 160, nullable: true })
  proveedorReferencia!: string | null;

  @CreateDateColumn({ name: 'ejecutado_en', type: 'timestamptz' })
  ejecutadoEn!: Date;
}
