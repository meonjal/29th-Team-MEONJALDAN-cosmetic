import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Brand } from '../domain/brand';
import {
  BrandNotFound,
  type CreateBrandCommand,
  type UpdateBrandCommand,
  type DeleteBrandCommand,
} from './index';
import { BrandCommandPort } from './outbound/brand-command.port';

@Injectable()
export class BrandTx {
  constructor(private readonly brands: BrandCommandPort) {}

  @Transactional()
  async create(command: CreateBrandCommand) {
    const item = Brand.register({
      id: randomUUID(),
      name: command.name,
      sortOrder: command.sortOrder,
    });
    await this.brands.insert(item);
    return { id: item.id, name: item.name, sortOrder: item.sortOrder };
  }

  @Transactional()
  async update(command: UpdateBrandCommand) {
    const item = await this.brands.findForUpdate(command.id);
    if (!item) throw new BrandNotFound();
    item.revise({ name: command.name, sortOrder: command.sortOrder });
    await this.brands.save(item);
    return { id: item.id, name: item.name, sortOrder: item.sortOrder };
  }

  @Transactional()
  async remove(command: DeleteBrandCommand) {
    if (!(await this.brands.remove(command.id))) throw new BrandNotFound();
  }
}
