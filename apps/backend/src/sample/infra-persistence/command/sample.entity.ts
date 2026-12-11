import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('samples')
export class SampleEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('varchar', { length: 100 })
  name!: string;
}
