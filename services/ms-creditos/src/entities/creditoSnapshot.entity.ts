import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { EncryptedJsonTransformer } from '../utils/encryptedJson.transformer';

@Entity({ name: 'credito_snapshots' })
@Index('UQ_credito_snapshots_credito_version', ['creditoId', 'version'], { unique: true })
export class CreditoSnapshotEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'uuid' })
  creditoId!: string;

  @Column({ name: 'version', type: 'int' })
  version!: number;

  @Column({
    name: 'estado_snapshot',
    type: 'text',
    transformer: EncryptedJsonTransformer,
  })
  estadoSnapshot!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
