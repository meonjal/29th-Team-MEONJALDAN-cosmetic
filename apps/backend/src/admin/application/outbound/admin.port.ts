import type { Admin } from '../../domain/admin';
import type { AdminView } from '../inbound/admin.usecase';
export abstract class AdminCommandPort {
  abstract lock(
    key: 'id' | 'loginId',
    value: string,
  ): Promise<Admin | undefined>;
  abstract save(account: Admin): Promise<void>;
  abstract insert(account: Admin): Promise<boolean>;
}
export abstract class AdminQueryPort {
  abstract credentials(loginId: string): Promise<string | undefined>;
  abstract list(id?: string): Promise<AdminView[]>;
}
