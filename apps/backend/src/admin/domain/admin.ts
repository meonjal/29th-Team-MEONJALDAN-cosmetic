import { randomUUID } from 'node:crypto';
export type AdminAction = 'unlock' | 'enable' | 'disable';
export class AdminError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export interface AdminState {
  id: string;
  loginId: string;
  name: string;
  passwordHash: string;
  status: string;
  failedLoginCount: number;
  lastLoginAt: Date | null;
  passwordChangedAt: Date;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export function normalizeLoginId(id: string) {
  const login = id.trim().toLowerCase();
  if (!/^[a-z0-9._-]{1,50}$/.test(login))
    throw new AdminError('ADMIN_INVALID', '아이디를 확인하세요.');
  return login;
}
function validName(name: string) {
  if (!name.trim() || [...name.trim()].length > 50)
    throw new AdminError('ADMIN_INVALID', '이름을 확인하세요.');
  return name.trim();
}
export class Admin {
  private constructor(private state: Readonly<AdminState>) {}
  static create(loginId: string, name: string, passwordHash: string) {
    const now = new Date();
    return new Admin({
      id: randomUUID(),
      loginId: normalizeLoginId(loginId),
      name: validName(name),
      passwordHash,
      status: 'ACTIVE',
      failedLoginCount: 0,
      lastLoginAt: null,
      passwordChangedAt: now,
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  static reconstitute(row: AdminState) {
    return new Admin(row);
  }
  get snapshot() {
    return this.state;
  }
  get view() {
    const {
      id,
      loginId,
      name,
      status,
      failedLoginCount,
      lastLoginAt,
      mustChangePassword,
      createdAt,
      updatedAt,
      passwordChangedAt,
    } = this.state;
    return {
      id,
      loginId,
      name,
      status,
      failedLoginCount,
      lastLoginAt,
      mustChangePassword,
      createdAt,
      updatedAt,
      passwordChangedAt,
    };
  }
  private apply(patch: Partial<AdminState>) {
    this.state = { ...this.state, ...patch, updatedAt: new Date() };
  }
  login(valid: boolean) {
    if (this.state.status === 'DISABLED') return 'ACCOUNT_DISABLED';
    if (this.state.status !== 'ACTIVE') return 'ACCOUNT_LOCKED';
    if (valid) {
      this.apply({ failedLoginCount: 0, lastLoginAt: new Date() });
      return 'SUCCESS';
    }
    const failedLoginCount = this.state.failedLoginCount + 1;
    const locked = failedLoginCount >= 5;
    this.apply({ failedLoginCount, status: locked ? 'LOCKED' : 'ACTIVE' });
    return locked ? 'LOCK_TRIGGERED' : 'INVALID_PASSWORD';
  }
  transition(action: AdminAction) {
    const status = this.state.status;
    if (
      (action === 'unlock' && status !== 'LOCKED') ||
      (action === 'enable' && status !== 'DISABLED') ||
      (action === 'disable' && status === 'DISABLED')
    )
      throw new AdminError('ADMIN_STATE_CONFLICT', '계정 상태를 확인하세요.');
    this.apply({
      status: action === 'disable' ? 'DISABLED' : 'ACTIVE',
      failedLoginCount: 0,
    });
  }
  rename(name: string) {
    this.apply({ name: validName(name) });
  }
  replacePassword(passwordHash: string, temporary: boolean) {
    this.apply({
      passwordHash,
      mustChangePassword: temporary,
      passwordChangedAt: new Date(),
      // 잠금 해제와 계정 활성화는 별도의 관리자 작업이다.
      failedLoginCount:
        this.state.status === 'LOCKED' ? this.state.failedLoginCount : 0,
    });
  }
}
