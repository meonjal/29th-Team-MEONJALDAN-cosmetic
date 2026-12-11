import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('social_login_nonces')
export class SocialLoginNonceEntity {
  @PrimaryColumn('char', { length: 64 }) hash!: string;
  @Column('timestamptz', { name: 'expires_at' }) expiresAt!: Date;
}
