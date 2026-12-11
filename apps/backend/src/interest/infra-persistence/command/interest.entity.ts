import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('interests')
@Unique('interests_name_unique', ['name'])
export class InterestEntity {
  @PrimaryColumn('uuid') id!: string;
  @Column('varchar', { length: 40 }) name!: string;
  @Column('integer', { name: 'sort_order' }) sortOrder!: number;
}
