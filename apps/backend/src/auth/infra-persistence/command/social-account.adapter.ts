import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { LessThan } from 'typeorm';
import type { SocialAccountPort } from '../../application/outbound/social-account.port';
import type { SignupConsent } from '../../domain/signup-consent';
import type { SocialProvider } from '../../domain/social-provider';
import { SocialLoginNonceEntity } from './social-login-nonce.entity';
@Injectable()
export class SocialAccountAdapter implements SocialAccountPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}
  async consumeNonce(hash: string, expiresAt: Date): Promise<boolean> {
    const now = new Date();
    if (expiresAt <= now) return false;
    const nonces = this.host.tx.getRepository(SocialLoginNonceEntity);
    await nonces.delete({ expiresAt: LessThan(now) });
    const result = await nonces
      .createQueryBuilder()
      .insert()
      .values({ hash, expiresAt })
      .orIgnore()
      .returning('hash')
      .execute();
    return result.raw.length === 1;
  }

  async findUserIdForLogin(provider: SocialProvider, subject: string) {
    const tx = this.host.tx;
    // 아직 연결 행이 없는 최초 로그인도 같은 제공자·계정 단위로 직렬화한다.
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      provider + ':' + subject,
    ]);
    const rows: { user_id: string }[] = await tx.query(
      'SELECT user_id FROM social_accounts WHERE provider=$1 AND subject=$2',
      [provider, subject],
    );
    return rows[0]?.user_id ?? null;
  }
  async recordSignupConsent(userId: string, consent: SignupConsent) {
    await this.host.tx.query(
      'INSERT INTO signup_consents (user_id,policy_version,terms_accepted,privacy_accepted,marketing_opt_in) VALUES ($1,$2,true,true,$3)',
      [userId, consent.policyVersion, consent.marketingOptIn],
    );
  }

  async link(provider: SocialProvider, subject: string, userId: string) {
    await this.host.tx.query(
      'INSERT INTO social_accounts(provider,subject,user_id) VALUES($1,$2,$3)',
      [provider, subject, userId],
    );
  }
}
