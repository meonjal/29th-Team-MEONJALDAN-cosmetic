import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { lt, and, eq, sql } from 'drizzle-orm';
import type { SocialAccountPort } from '../../application/outbound/social-account.port';
import type { SignupConsent } from '../../domain/signup-consent';
import type { SocialProvider } from '../../domain/social-provider';
import { nonces, socialAccounts, signupConsents } from '../../../app/schema';
@Injectable()
export class SocialAccountAdapter implements SocialAccountPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async consumeNonce(hash: string, expiresAt: Date): Promise<boolean> {
    const now = new Date();
    if (expiresAt <= now) return false;

    const tx = this.host.tx;
    await tx.delete(nonces).where(lt(nonces.expiresAt, now));
    const inserted = await tx
      .insert(nonces)
      .values({ hash, expiresAt })
      .onConflictDoNothing()
      .returning({ hash: nonces.hash });
    return inserted.length === 1;
  }
  async findUserIdForLogin(provider: SocialProvider, subject: string) {
    const tx = this.host.tx;
    // 최초 가입도 같은 제공자·계정 단위로 직렬화한다.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${provider + ':' + subject},0))`,
    );
    const [account] = await tx
      .select({ userId: socialAccounts.userId })
      .from(socialAccounts)
      .where(
        and(
          eq(socialAccounts.provider, provider),
          eq(socialAccounts.subject, subject),
        ),
      );
    return account?.userId ?? null;
  }
  async recordSignupConsent(userId: string, consent: SignupConsent) {
    await this.host.tx.insert(signupConsents).values({
      userId,
      policyVersion: consent.policyVersion,
      termsAccepted: true,
      privacyAccepted: true,
      marketingOptIn: consent.marketingOptIn,
    });
  }
  async link(provider: SocialProvider, subject: string, userId: string) {
    await this.host.tx
      .insert(socialAccounts)
      .values({ provider, subject, userId });
  }
}
