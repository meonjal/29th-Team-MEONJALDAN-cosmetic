import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { WriteAdapter } from '../../../app/persistence.module';
import {
  admins,
  adminSessions as sessions,
  adminLoginHistories as history,
} from '../../../app/schema';
import type { ClientInfo } from '../../application';
import type { SessionPort } from '../../application/outbound/auth.port';
import { sessionSeconds } from '../../domain/admin-session';
@Injectable()
export class SessionAdapter implements SessionPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async issue(adminId: string, tokenHash: string) {
    const [active] = await this.host.tx
      .select({ id: admins.id })
      .from(admins)
      .where(and(eq(admins.id, adminId), eq(admins.status, 'ACTIVE')))
      .for('share');
    if (!active) throw new Error('활성 관리자만 세션을 발급할 수 있습니다.');
    await this.host.tx.insert(sessions).values({
      id: randomUUID(),
      adminId,
      tokenHash,
      expiresAt: sql`now()+${sessionSeconds} * interval '1 second'`,
    });
  }
  async revoke(id: string, hash?: string) {
    await this.host.tx
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(
        and(
          eq(sessions.adminId, id),
          isNull(sessions.revokedAt),
          hash ? eq(sessions.tokenHash, hash) : undefined,
        ),
      );
  }
  async authenticateAndTouch(hash: string) {
    // DB 시각으로 만료 검사와 갱신을 한 번에 처리하고 절대 만료는 연장하지 않는다.
    const [row] = await this.host.tx
      .update(sessions)
      .set({
        lastAccessedAt: sql`greatest(${sessions.lastAccessedAt}, statement_timestamp())`,
      })
      .from(admins)
      .where(
        and(
          eq(sessions.adminId, admins.id),
          eq(sessions.tokenHash, hash),
          isNull(sessions.revokedAt),
          eq(admins.status, 'ACTIVE'),
          gt(sessions.expiresAt, sql`statement_timestamp()`),
          gt(
            sessions.lastAccessedAt,
            sql`statement_timestamp() - interval '30 minutes'`,
          ),
        ),
      )
      .returning({
        id: sessions.adminId,
        loginId: admins.loginId,
        mustChangePassword: admins.mustChangePassword,
        tokenHash: sessions.tokenHash,
      });
    return row;
  }
  async record(
    adminId: string | null,
    result: string,
    actorId?: string,
    client?: ClientInfo,
  ) {
    // 관리자 물리 삭제는 쓰기 중지 시에만 허용한다. 서로의 계정을 수정할 때
    // 이미 잠근 대상 외에 상대 행까지 잠그지 않도록 존재만 확인한다.
    const ids = [
      ...new Set(
        [adminId, actorId]
          .filter((id): id is string => id != null)
          .map((id) => id.toLowerCase()),
      ),
    ];
    if (ids.length) {
      const found = await this.host.tx
        .select({ id: admins.id })
        .from(admins)
        .where(inArray(admins.id, ids));
      if (found.length !== ids.length)
        throw new Error('이력에 기록할 관리자를 찾을 수 없습니다.');
    }
    await this.host.tx
      .insert(history)
      .values({ id: randomUUID(), adminId, result, actorId, ...client });
  }
}
