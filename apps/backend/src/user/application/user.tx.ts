import type { InitialProfile } from '../domain/user.props';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { User } from '../domain/user';
import { UserCommandPort } from './outbound/user-command.port';
import type { ReplaceProfileCommand } from './inbound/dto/replace-profile.dto';

@Injectable()
export class UserTx {
  @Transactional()
  async replaceProfile(command: ReplaceProfileCommand): Promise<string[]> {
    return this.users.replaceProfile(command.userId, command.profile);
  }

  constructor(private readonly users: UserCommandPort) {}

  @Transactional()
  async createProfile(profile: InitialProfile) {
    const user = User.register({ ...profile, id: randomUUID() });
    await this.users.insert(user);
    return user.id;
  }
}
