import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { eq } from 'drizzle-orm';
import { constraintName } from '../../../app/persistence.module';
import { Brand } from '../../domain/brand';
import { BrandNameConflict, BrandInUse } from '../../application/brand.errors';
import type { BrandCommandPort } from '../../application/outbound/brand-command.port';
import { brands } from '../../../app/schema';

function translateWriteError(error: unknown): never {
  if (
    constraintName(error, '23503') === 'user_preferred_brands_brand_fk' ||
    constraintName(error, '23503') === 'products_brand_fk'
  )
    throw new BrandInUse();
  if (constraintName(error, '23505') === 'brands_name_unique')
    throw new BrandNameConflict();
  throw error;
}
@Injectable()
export class BrandCommandAdapter implements BrandCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async insert({ id, name, sortOrder }: Brand) {
    await this.host.tx
      .insert(brands)
      .values({ id, name, sortOrder })
      .catch(translateWriteError);
  }
  async findForUpdate(id: string) {
    const [row] = await this.host.tx
      .select()
      .from(brands)
      .where(eq(brands.id, id))
      .for('update');
    return row ? Brand.reconstitute(row) : null;
  }
  async save({ id, name, sortOrder }: Brand) {
    await this.host.tx
      .update(brands)
      .set({ name, sortOrder })
      .where(eq(brands.id, id))
      .catch(translateWriteError);
  }
  async remove(id: string) {
    const result = await this.host.tx
      .delete(brands)
      .where(eq(brands.id, id))
      .catch(translateWriteError);
    return result.rowCount === 1;
  }
}
