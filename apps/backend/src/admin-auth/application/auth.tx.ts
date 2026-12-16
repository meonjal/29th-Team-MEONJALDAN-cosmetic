import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import {
  AdminUseCase,
  AdminError,
  type AdminAction,
} from '../../admin/application';
import { SessionPort } from './outbound/auth.port';
import type { ClientInfo, Principal } from './index';
import { newSession } from '../domain/admin-session';
@Injectable()
export class AdminAuthTx {
  constructor(
    private readonly admins: AdminUseCase,
    private readonly sessions: SessionPort,
  ) {}
  @Transactional()
  async login(
    loginId: string,
    checkedHash: string | undefined,
    valid: boolean,
    client: ClientInfo,
  ) {
    const account = await this.admins.lockLogin(loginId);
    if (!account) {
      await this.sessions.record(null, 'ADMIN_NOT_FOUND', undefined, client);
      return null;
    }
    const { id } = account.view;
    if (checkedHash !== account.snapshot.passwordHash) {
      await this.sessions.record(id, 'CREDENTIAL_CHANGED', undefined, client);
      return null;
    }
    const result = account.login(valid);
    await this.admins.save(account);
    await this.sessions.record(id, result, undefined, client);
    if (result === 'LOCK_TRIGGERED') await this.sessions.revoke(id);
    if (result !== 'SUCCESS') return null;
    const { token, tokenHash } = newSession();
    await this.sessions.issue(id, tokenHash);
    return { token, admin: account.view };
  }
  @Transactional()
  async create(
    actor: Principal | null,
    loginId: string,
    name: string,
    hash: string,
  ) {
    const account = await this.admins.create(loginId, name, hash);
    await this.sessions.record(account.view.id, 'CREATED', actor?.id);
    return account.view;
  }
  @Transactional()
  async update(
    actor: Principal,
    id: string,
    action: AdminAction | 'rename',
    name?: string,
  ) {
    const account = await this.admins.lock(id);
    if (action === 'rename') account.rename(name ?? '');
    else account.transition(action);
    await this.admins.save(account);
    if (action === 'disable') await this.sessions.revoke(id);
    await this.sessions.record(id, action.toUpperCase(), actor.id);
    return account.view;
  }
  @Transactional()
  async recover(loginId: string) {
    const account = await this.admins.lockLogin(loginId);
    if (!account)
      throw new AdminError('ADMIN_NOT_FOUND', '관리자를 찾을 수 없습니다.');
    account.transition('unlock');
    await this.admins.save(account);
    await this.sessions.record(account.view.id, 'CLI_UNLOCK');
  }
  @Transactional()
  async password(
    actor: Principal,
    id: string,
    hash: string,
    checkedHash?: string,
  ) {
    const account = await this.admins.lock(id);
    const temporary = actor.id !== id;
    if (
      !temporary &&
      (account.snapshot.passwordHash !== checkedHash ||
        account.view.status !== 'ACTIVE')
    )
      throw new AdminError('ADMIN_UNAUTHORIZED', '다시 로그인하세요.');
    account.replacePassword(hash, temporary);
    await this.admins.save(account);
    await this.sessions.revoke(id);
    await this.sessions.record(
      id,
      temporary ? 'PASSWORD_RESET' : 'PASSWORD_CHANGED',
      actor.id,
    );
  }
  @Transactional()
  async logout(actor: Principal, all: boolean) {
    await this.sessions.revoke(actor.id, all ? undefined : actor.tokenHash);
    await this.sessions.record(
      actor.id,
      all ? 'LOGOUT_ALL' : 'LOGOUT',
      actor.id,
    );
  }
}
