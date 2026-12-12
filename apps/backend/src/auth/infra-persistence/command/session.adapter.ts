import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { SessionPort } from '../../application/outbound/session.port';

const expiresIn = 3600;
function digest(id: string) {
  return createHash('sha256').update(id).digest('hex');
}

@Injectable()
export class SessionAdapter implements SessionPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}

  async issue(userId: string) {
    const sessionId = randomBytes(32).toString('hex');
    const tx = this.host.tx;
    await tx.query(
      'DELETE FROM user_sessions WHERE expires_at <= CURRENT_TIMESTAMP',
    );
    await tx.query(
      "INSERT INTO user_sessions(token_hash, user_id, expires_at) VALUES ($1, $2, CURRENT_TIMESTAMP + $3 * interval '1 second')",
      [digest(sessionId), userId, expiresIn],
    );
    return { sessionId, expiresIn };
  }

  async findUser(sessionId: string) {
    const rows: { user_id: string }[] = await this.host.tx.query(
      'SELECT user_id FROM user_sessions WHERE token_hash = $1 AND expires_at > CURRENT_TIMESTAMP',
      [digest(sessionId)],
    );
    return rows[0]?.user_id;
  }

  async revoke(sessionId: string) {
    await this.host.tx.query(
      'DELETE FROM user_sessions WHERE token_hash = $1',
      [digest(sessionId)],
    );
  }
}
