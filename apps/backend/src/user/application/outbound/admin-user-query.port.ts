import type {
  AdminUserDetail,
  AdminUserSearch,
  AdminUserSummary,
} from '../index';
export abstract class AdminUserQueryPort {
  abstract findPage(search: AdminUserSearch): Promise<AdminUserSummary[]>;
  abstract findOne(userId: string): Promise<AdminUserDetail | null>;
}
