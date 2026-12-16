import { Injectable } from '@nestjs/common';
import { eq, getTableColumns } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import { admins } from '../../../app/schema';
import type { AdminQueryPort } from '../../application/outbound/admin.port';
@Injectable()
export class AdminQueryAdapter implements AdminQueryPort {
  constructor(private readonly db: Database) {}
  async credentials(loginId: string) {
    const [row] = await this.db.client
      .select({ hash: admins.passwordHash })
      .from(admins)
      .where(eq(admins.loginId, loginId));
    return row?.hash;
  }
  async list(id?: string) {
    const { passwordHash, ...fields } = getTableColumns(admins);
    void passwordHash;
    return this.db.client
      .select(fields)
      .from(admins)
      .where(id ? eq(admins.id, id) : undefined)
      .orderBy(admins.loginId);
  }
}
