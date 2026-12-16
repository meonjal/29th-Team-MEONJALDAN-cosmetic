import type { AdminView, AdminAction } from '../../../admin/application';
export type Principal = {
  id: string;
  loginId: string;
  mustChangePassword: boolean;
  tokenHash: string;
};
export type ClientInfo = { ipAddress: string; userAgent: string };
export type HistoryItem = {
  id: string;
  actorId: string | null;
  result: string;
  createdAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
};
export abstract class AdminAuthUseCase {
  abstract login(
    loginId: string,
    password: string,
    client: ClientInfo,
  ): Promise<{ token: string; admin: AdminView }>;
  abstract authenticate(token: string): Promise<Principal | undefined>;
  abstract logout(actor: Principal, all: boolean): Promise<void>;
  abstract change(
    actor: Principal,
    current: string,
    next: string,
  ): Promise<void>;
  abstract create(
    actor: Principal | null,
    loginId: string,
    name: string,
  ): Promise<{ admin: AdminView; temporaryPassword: string }>;
  abstract update(
    actor: Principal,
    id: string,
    action: AdminAction | 'rename',
    name?: string,
  ): Promise<AdminView>;
  abstract reset(
    actor: Principal,
    id: string,
  ): Promise<{ temporaryPassword: string }>;
  abstract recover(loginId: string): Promise<void>;
  abstract history(
    id: string,
    limit: number,
    offset: number,
  ): Promise<{
    data: HistoryItem[];
    pagination: { limit: number; offset: number; total: number };
  }>;
}
