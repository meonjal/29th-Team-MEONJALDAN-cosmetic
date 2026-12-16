import type { Admin } from '../../domain/admin';
export type AdminView = Admin['view'];
export abstract class AdminUseCase {
  abstract credentials(loginId: string): Promise<string | undefined>;
  abstract lock(id: string): Promise<Admin>;
  abstract lockLogin(loginId: string): Promise<Admin | undefined>;
  abstract save(account: Admin): Promise<void>;
  abstract create(loginId: string, name: string, hash: string): Promise<Admin>;
  abstract list(): Promise<AdminView[]>;
  abstract detail(id: string): Promise<AdminView>;
}
