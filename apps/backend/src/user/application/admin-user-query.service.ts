import { Injectable } from '@nestjs/common';
import type { AdminUserSearch, AdminUserQueryUseCase } from './index';
import { AdminUserQueryPort } from './outbound/admin-user-query.port';
@Injectable()
export class AdminUserQueryService implements AdminUserQueryUseCase {
  constructor(private readonly users: AdminUserQueryPort) {}
  async list(search: AdminUserSearch) {
    const rows = await this.users.findPage({
      ...search,
      limit: search.limit + 1,
    });
    const items = rows.slice(0, search.limit);
    const last = items.at(-1);
    return {
      items,
      next:
        rows.length > search.limit && last
          ? { userId: last.userId, joinedAt: last.joinedAt }
          : null,
    };
  }
  detail(userId: string) {
    return this.users.findOne(userId);
  }
}
