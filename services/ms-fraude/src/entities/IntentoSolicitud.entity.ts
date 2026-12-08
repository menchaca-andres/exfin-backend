import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'intentos_solicitud' })
export class IntentoSolicitud {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'solicitud_id', type: 'varchar', length: 100 })
  solicitudId!: string;

  @Index()
  @Column({ name: 'ci_hash', type: 'varchar', length: 64 })
  ciHash!: string;

  @Index()
  @Column({ name: 'dispositivo_id', type: 'varchar', length: 120 })
  dispositivoId!: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;
}
