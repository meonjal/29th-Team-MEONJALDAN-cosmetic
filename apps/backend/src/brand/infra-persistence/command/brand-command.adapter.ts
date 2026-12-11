import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { Brand } from '../../domain/brand';
import { BrandNameConflict, BrandInUse } from '../../application/brand.errors';
import type { BrandCommandPort } from '../../application/outbound/brand-command.port';
import { BrandEntity } from './brand.entity';

function translateWriteError(error: unknown): never {
  if (
    error instanceof QueryFailedError &&
    'code' in error.driverError &&
    error.driverError.code === '23503' &&
    'constraint' in error.driverError &&
    error.driverError.constraint === 'user_preferred_brands_brand_fk'
  )
    throw new BrandInUse();
  if (
    error instanceof QueryFailedError &&
    'code' in error.driverError &&
    error.driverError.code === '23505' &&
    'constraint' in error.driverError &&
    error.driverError.constraint === 'brands_name_unique'
  )
    throw new BrandNameConflict();
  throw error;
}

@Injectable()
export class BrandCommandAdapter implements BrandCommandPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}
  private get repository() {
    return this.host.tx.getRepository(BrandEntity);
  }

  async insert({ id, name, sortOrder }: Brand) {
    await this.repository
      .insert({ id, name, sortOrder })
      .catch(translateWriteError);
  }

  async findForUpdate(id: string) {
    const row = await this.repository.findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    return row ? Brand.reconstitute(row) : null;
  }

  async save({ id, name, sortOrder }: Brand) {
    await this.repository
      .update(id, { name, sortOrder })
      .catch(translateWriteError);
  }

  async remove(id: string) {
    const result = await this.repository.delete(id).catch(translateWriteError);
    return result.affected === 1;
  }
}
