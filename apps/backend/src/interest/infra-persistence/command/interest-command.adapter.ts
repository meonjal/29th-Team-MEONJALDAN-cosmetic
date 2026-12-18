import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { eq, sql } from 'drizzle-orm';
import { constraintName } from '../../../app/persistence.module';
import { Interest } from '../../domain/interest';
import {
  InterestNameConflict,
  InterestInUse,
} from '../../application/interest.errors';
import type { InterestCommandPort } from '../../application/outbound/interest-command.port';
import { interests, postTopics, userInterests } from '../../../app/schema';

function translateWriteError(error: unknown): never {
  if (constraintName(error, '23505') === 'interests_name_unique')
    throw new InterestNameConflict();
  throw error;
}
@Injectable()
export class InterestCommandAdapter implements InterestCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async insert({ id, name, sortOrder }: Interest) {
    await this.host.tx
      .insert(interests)
      .values({ id, name, sortOrder })
      .catch(translateWriteError);
  }
  async findForUpdate(id: string) {
    const [row] = await this.host.tx
      .select()
      .from(interests)
      .where(eq(interests.id, id))
      .for('update');
    return row ? Interest.reconstitute(row) : null;
  }
  async save({ id, name, sortOrder }: Interest) {
    await this.host.tx
      .update(interests)
      .set({ name, sortOrder })
      .where(eq(interests.id, id))
      .catch(translateWriteError);
  }
  async remove(id: string) {
    if (!(await this.findForUpdate(id))) return false;
    // 잠금 대기 중 커밋된 참조까지 새 문장 스냅샷으로 확인한다.
    const {
      rows: [row],
    } = await this.host.tx.execute<{ used: boolean }>(sql`
      SELECT EXISTS (SELECT 1 FROM ${postTopics} WHERE ${postTopics.interestId} = ${id})
          OR EXISTS (SELECT 1 FROM ${userInterests} WHERE ${userInterests.interestId} = ${id}) AS used`);
    if (row.used) throw new InterestInUse();
    const result = await this.host.tx
      .delete(interests)
      .where(eq(interests.id, id));
    return result.rowCount === 1;
  }
}
