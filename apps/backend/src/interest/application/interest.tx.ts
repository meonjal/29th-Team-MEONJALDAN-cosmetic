import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Interest } from '../domain/interest';
import {
  InterestNotFound,
  type CreateInterestCommand,
  type UpdateInterestCommand,
  type DeleteInterestCommand,
} from './index';
import { InterestCommandPort } from './outbound/interest-command.port';

@Injectable()
export class InterestTx {
  constructor(private readonly interests: InterestCommandPort) {}

  @Transactional()
  async create(command: CreateInterestCommand) {
    const item = Interest.register({
      id: randomUUID(),
      name: command.name,
      sortOrder: command.sortOrder,
    });
    await this.interests.insert(item);
    return { id: item.id, name: item.name, sortOrder: item.sortOrder };
  }

  @Transactional()
  async update(command: UpdateInterestCommand) {
    const item = await this.interests.findForUpdate(command.id);
    if (!item) throw new InterestNotFound();
    item.revise({ name: command.name, sortOrder: command.sortOrder });
    await this.interests.save(item);
    return { id: item.id, name: item.name, sortOrder: item.sortOrder };
  }

  @Transactional()
  async remove(command: DeleteInterestCommand) {
    if (!(await this.interests.remove(command.id)))
      throw new InterestNotFound();
  }
}
