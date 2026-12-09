import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'beneficios_educacion' })
export class BeneficioEducacionEntity {
  @PrimaryColumn({ name: 'solicitante_id', type: 'varchar', length: 120 })
  solicitanteId!: string;

  @Column({ name: 'nivel', type: 'int', default: 0 })
  nivel!: number;

  @Column({ name: 'puntos', type: 'int', default: 0 })
  puntos!: number;

  @Column({
    name: 'bonificacion_tasa',
    type: 'numeric',
    precision: 6,
    scale: 2,
    default: 0,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  bonificacionTasa!: number;

  @Column({ name: 'cursos_completados', type: 'int', default: 0 })
  cursosCompletados!: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
