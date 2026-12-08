import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { EncryptedColumnTransformer } from '@neolend/shared';

@Entity({ name: 'identidades_robadas' })
export class IdentidadRobada {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ name: 'ci_hash', type: 'varchar', length: 64 })
  ciHash!: string;

  @Column({
    name: 'ci_cifrado',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  ci!: string;

  @Column({
    name: 'nombre_reportado',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  nombreReportado!: string;

  @Column({ name: 'vector_biometrico', type: 'jsonb' })
  vectorBiometrico!: number[];

  @Column({ type: 'varchar', length: 255 })
  motivo!: string;

  @Column({ type: 'varchar', length: 100, default: 'BASE_NACIONAL_LOCAL' })
  fuente!: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;
}
