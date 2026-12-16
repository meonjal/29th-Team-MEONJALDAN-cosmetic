import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  AdminUseCase,
  AdminError,
  normalizeLoginId,
  type AdminAction,
} from '../../admin/application';
import { allowedPassword, digest } from '../domain/admin-session';
import {
  HistoryPort,
  PasswordHasherPort,
  SessionPort,
} from './outbound/auth.port';
import type { AdminAuthUseCase, Principal, ClientInfo } from './index';
import { AdminAuthTx } from './auth.tx';
function other(actor: Principal, id: string) {
  if (actor.id === id.toLowerCase())
    throw new AdminError(
      'ADMIN_SELF_FORBIDDEN',
      '다른 관리자만 처리할 수 있습니다.',
    );
}
@Injectable()
export class AdminAuthService implements AdminAuthUseCase {
  constructor(
    private readonly admins: AdminUseCase,
    private readonly passwords: PasswordHasherPort,
    private readonly sessions: SessionPort,
    private readonly histories: HistoryPort,
    private readonly tx: AdminAuthTx,
  ) {}
  async login(raw: string, password: string, client: ClientInfo) {
    const loginId = normalizeLoginId(raw);
    const hash = await this.admins.credentials(loginId);
    const valid = await this.passwords.verify(password, hash);
    // 실패 횟수와 이력이 커밋된 뒤 HTTP 오류로 변환한다.
    const result = await this.tx.login(loginId, hash, valid, client);
    if (!result)
      throw new AdminError(
        'ADMIN_LOGIN_FAILED',
        '아이디 또는 비밀번호를 확인하세요.',
      );
    return result;
  }
  authenticate(token: string) {
    return this.sessions.authenticateAndTouch(digest(token));
  }
  logout(actor: Principal, all: boolean) {
    return this.tx.logout(actor, all);
  }
  async change(actor: Principal, current: string, next: string) {
    const password = next.normalize('NFC');
    if (
      !allowedPassword(actor.loginId, password) ||
      password === current.normalize('NFC')
    )
      throw new AdminError(
        'ADMIN_PASSWORD_INVALID',
        '기존과 다른 안전한 비밀번호를 10~128자로 입력하세요.',
      );
    const hash = await this.admins.credentials(actor.loginId);
    if (!hash || !(await this.passwords.verify(current, hash)))
      throw new AdminError(
        'ADMIN_PASSWORD_INVALID',
        '현재 비밀번호를 확인하세요.',
      );
    await this.tx.password(
      actor,
      actor.id,
      await this.passwords.hash(password),
      hash,
    );
  }
  async create(actor: Principal | null, loginId: string, name: string) {
    const temporaryPassword = randomBytes(18).toString('base64url');
    const admin = await this.tx.create(
      actor,
      loginId,
      name,
      await this.passwords.hash(temporaryPassword),
    );
    return { admin, temporaryPassword };
  }
  update(
    actor: Principal,
    id: string,
    action: AdminAction | 'rename',
    name?: string,
  ) {
    if (action !== 'rename') other(actor, id);
    return this.tx.update(actor, id, action, name);
  }
  async reset(actor: Principal, id: string) {
    other(actor, id);
    const temporaryPassword = randomBytes(18).toString('base64url');
    await this.tx.password(
      actor,
      id,
      await this.passwords.hash(temporaryPassword),
    );
    return { temporaryPassword };
  }
  recover(loginId: string) {
    return this.tx.recover(normalizeLoginId(loginId));
  }
  async history(id: string, limit: number, offset: number) {
    await this.admins.detail(id);
    return this.histories.list(id, limit, offset);
  }
}
