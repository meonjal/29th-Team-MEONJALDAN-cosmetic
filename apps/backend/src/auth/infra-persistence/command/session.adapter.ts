import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { InvalidSocialCredential } from '../../application/inbound/auth.errors';
import { sessions, users } from '../../../app/schema';
import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  lockReferences,
  type WriteAdapter,
} from '../../../app/persistence.module';
import type { SessionPort } from '../../application/outbound/session.port';

const expiresIn = 3600;
function digest(id: string) {
  return createHash('sha256').update(id).digest('hex');
}

@Injectable()
export class SessionAdapter implements SessionPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async issue(userId: string) {
    const sessionId = randomBytes(32).toString('hex');
    const tx = this.host.tx;

    if (!(await lockReferences(tx, users, [userId])))
      throw new InvalidSocialCredential();
    await tx
      .delete(sessions)
      .where(lte(sessions.expiresAt, sql`CURRENT_TIMESTAMP`));
    await tx.insert(sessions).values({
      tokenHash: digest(sessionId),
      userId,
      expiresAt: sql`CURRENT_TIMESTAMP + ${expiresIn} * interval '1 second'`,
    });
    return { sessionId, expiresIn };
  }
  async findUser(sessionId: string) {
    const [row] = await this.host.tx
      .select({ userId: sessions.userId })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, digest(sessionId)),
          gt(sessions.expiresAt, sql`CURRENT_TIMESTAMP`),
        ),
      );
    return row?.userId;
  }
  async revoke(sessionId: string) {
    await this.host.tx
      .delete(sessions)
      .where(eq(sessions.tokenHash, digest(sessionId)));
  }
}
