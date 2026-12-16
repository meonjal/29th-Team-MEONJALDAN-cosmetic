import { Injectable } from '@nestjs/common';
import { Admin, AdminError } from '../domain/admin';
import { AdminCommandPort, AdminQueryPort } from './outbound/admin.port';
import type { AdminUseCase } from './index';
function missing(): never {
  throw new AdminError('ADMIN_NOT_FOUND', '관리자를 찾을 수 없습니다.');
}
@Injectable()
export class AdminService implements AdminUseCase {
  constructor(
    private readonly writes: AdminCommandPort,
    private readonly reads: AdminQueryPort,
  ) {}
  credentials(loginId: string) {
    return this.reads.credentials(loginId);
  }
  async lock(id: string) {
    return (await this.writes.lock('id', id)) ?? missing();
  }
  lockLogin(loginId: string) {
    return this.writes.lock('loginId', loginId);
  }
  save(account: Admin) {
    return this.writes.save(account);
  }
  async create(loginId: string, name: string, hash: string) {
    const account = Admin.create(loginId, name, hash);
    if (!(await this.writes.insert(account)))
      throw new AdminError('ADMIN_DUPLICATE', '이미 사용 중인 아이디입니다.');
    return account;
  }
  list() {
    return this.reads.list();
  }
  async detail(id: string) {
    return (await this.reads.list(id))[0] ?? missing();
  }
}
