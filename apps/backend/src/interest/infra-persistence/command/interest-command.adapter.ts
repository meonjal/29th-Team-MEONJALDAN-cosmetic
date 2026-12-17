import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { eq } from 'drizzle-orm';
import { constraintName } from '../../../app/persistence.module';
import { Interest } from '../../domain/interest';
import {
  InterestNameConflict,
  InterestInUse,
} from '../../application/interest.errors';
import type { InterestCommandPort } from '../../application/outbound/interest-command.port';
import { interests } from '../../../app/schema';

function translateWriteError(error: unknown): never {
  const reference = constraintName(error, '23503');
  if (
    reference === 'user_interests_interest_fk' ||
    reference === 'post_topics_interest_fk'
  )
    throw new InterestInUse();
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
    const result = await this.host.tx
      .delete(interests)
      .where(eq(interests.id, id))
      .catch(translateWriteError);
    return result.rowCount === 1;
  }
}
