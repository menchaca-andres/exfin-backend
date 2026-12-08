import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { EncryptedJsonTransformer } from '../utils/encryptedJson.transformer';

export type CreditoDomainEventType =
  | 'CREDITO_SOLICITADO'
  | 'SCORING_EVALUADO'
  | 'ESCALADO_REVISION_MANUAL'
  | 'CREDITO_APROBADO_AUTO'
  | 'CREDITO_APROBADO_MANUAL'
  | 'CREDITO_RECHAZADO'
  | 'ACUERDO_COBRANZA_REGISTRADO'
  | 'CREDITO_REESTRUCTURADO';

@Entity({ name: 'credito_events' })
@Index('UQ_credito_events_credito_version', ['creditoId', 'version'], { unique: true })
@Index('IDX_credito_events_credito_occurred', ['creditoId', 'occurredAt'])
export class CreditoEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'credito_id', type: 'uuid' })
  creditoId!: string;

  @Column({ name: 'version', type: 'int' })
  version!: number;

  @Column({ name: 'event_type', type: 'varchar', length: 64 })
  eventType!: CreditoDomainEventType;

  @Column({
    name: 'payload',
    type: 'text',
    transformer: EncryptedJsonTransformer,
  })
  payload!: Record<string, unknown>;

  @Column({ name: 'actor_id', type: 'varchar', length: 120, nullable: true })
  actorId!: string | null;

  @Column({ name: 'actor_rol', type: 'varchar', length: 40, nullable: true })
  actorRol!: string | null;

  @Column({ name: 'correlation_id', type: 'varchar', length: 120, nullable: true })
  correlationId!: string | null;

  @Column({ name: 'external_event_id', type: 'varchar', length: 120, nullable: true })
  externalEventId!: string | null;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt!: Date;
}
