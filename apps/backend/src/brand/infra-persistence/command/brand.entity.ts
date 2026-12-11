import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('brands')
@Unique('brands_name_unique', ['name'])
export class BrandEntity {
  @PrimaryColumn('uuid') id!: string;
  @Column('varchar', { length: 40 }) name!: string;
  @Column('integer', { name: 'sort_order' }) sortOrder!: number;
}
