import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('users')
export class UserEntity {
  @PrimaryColumn('uuid') id!: string;
  @Column('varchar', { length: 12, nullable: true }) nickname?: string | null;
  @Column('text', { nullable: true }) name!: string | null;
  @Column('text', { name: 'phone_number', nullable: true }) phoneNumber!:
    string | null;
  @Column('text', { nullable: true }) email!: string | null;
  @Column('text', { name: 'profile_image_url', nullable: true })
  profileImageUrl!: string | null;
  @Column('text', {
    name: 'additional_profile_image_urls',
    array: true,
    default: () => "'{}'::text[]",
  })
  additionalProfileImageUrls?: string[];
  @Column('text', {
    name: 'profile_image_object_keys',
    array: true,
    default: () => "'{}'::text[]",
  })
  profileImageObjectKeys?: string[];
}
