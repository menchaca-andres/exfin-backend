import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { EncryptedColumnTransformer } from '@neolend/shared';

@Entity({ name: 'claves_firma' })
export class ClaveFirma {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  fingerprint!: string;

  @Column({ type: 'varchar', length: 32, default: 'Ed25519' })
  algoritmo!: string;

  @Column({ name: 'public_key_pem', type: 'text' })
  publicKeyPem!: string;

  @Column({
    name: 'private_key_pem_cifrada',
    type: 'text',
    transformer: EncryptedColumnTransformer,
  })
  privateKeyPem!: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn!: Date;
}
