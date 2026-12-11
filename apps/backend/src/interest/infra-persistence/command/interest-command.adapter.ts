import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { Interest } from '../../domain/interest';
import {
  InterestNameConflict,
  InterestInUse,
} from '../../application/interest.errors';
import type { InterestCommandPort } from '../../application/outbound/interest-command.port';
import { InterestEntity } from './interest.entity';

function translateWriteError(error: unknown): never {
  if (
    error instanceof QueryFailedError &&
    'code' in error.driverError &&
    error.driverError.code === '23503' &&
    'constraint' in error.driverError &&
    error.driverError.constraint === 'user_interests_interest_fk'
  )
    throw new InterestInUse();
  if (
    error instanceof QueryFailedError &&
    'code' in error.driverError &&
    error.driverError.code === '23505' &&
    'constraint' in error.driverError &&
    error.driverError.constraint === 'interests_name_unique'
  )
    throw new InterestNameConflict();
  throw error;
}

@Injectable()
export class InterestCommandAdapter implements InterestCommandPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}
  private get repository() {
    return this.host.tx.getRepository(InterestEntity);
  }

  async insert({ id, name, sortOrder }: Interest) {
    await this.repository
      .insert({ id, name, sortOrder })
      .catch(translateWriteError);
  }

  async findForUpdate(id: string) {
    const row = await this.repository.findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    return row ? Interest.reconstitute(row) : null;
  }

  async save({ id, name, sortOrder }: Interest) {
    await this.repository
      .update(id, { name, sortOrder })
      .catch(translateWriteError);
  }

  async remove(id: string) {
    const result = await this.repository.delete(id).catch(translateWriteError);
    return result.affected === 1;
  }
}
