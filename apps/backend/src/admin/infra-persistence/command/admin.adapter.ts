import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { eq } from 'drizzle-orm';
import type { WriteAdapter } from '../../../app/persistence.module';
import { admins } from '../../../app/schema';
import { Admin } from '../../domain/admin';
import type { AdminCommandPort } from '../../application/outbound/admin.port';
@Injectable()
export class AdminCommandAdapter implements AdminCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async lock(key: 'id' | 'loginId', value: string) {
    const [row] = await this.host.tx
      .select()
      .from(admins)
      .where(eq(admins[key], value))
      .for('update');
    return row && Admin.reconstitute(row);
  }
  async save(account: Admin) {
    const { id, ...state } = account.snapshot;
    await this.host.tx.update(admins).set(state).where(eq(admins.id, id));
  }
  async insert(account: Admin) {
    const rows = await this.host.tx
      .insert(admins)
      .values(account.snapshot)
      .onConflictDoNothing({ target: admins.loginId })
      .returning({ id: admins.id });
    return rows.length === 1;
  }
}
