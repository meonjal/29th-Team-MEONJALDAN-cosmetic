import type {
  ClientInfo,
  Principal,
  HistoryItem,
} from '../inbound/auth.usecase';
export abstract class PasswordHasherPort {
  abstract hash(password: string): Promise<string>;
  abstract verify(password: string, hash?: string): Promise<boolean>;
}
export abstract class SessionPort {
  abstract issue(id: string, hash: string): Promise<void>;
  abstract revoke(id: string, hash?: string): Promise<void>;
  abstract authenticateAndTouch(hash: string): Promise<Principal | undefined>;
  abstract record(
    adminId: string | null,
    result: string,
    actorId?: string,
    client?: ClientInfo,
  ): Promise<void>;
}
export abstract class HistoryPort {
  abstract list(
    id: string,
    limit: number,
    offset: number,
  ): Promise<{
    data: HistoryItem[];
    pagination: { limit: number; offset: number; total: number };
  }>;
}
