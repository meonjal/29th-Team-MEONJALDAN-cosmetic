import type { RegisterUserProps } from './user.props';

export class User {
  readonly id: string;
  readonly name: string | null;
  readonly email: string | null;
  readonly phoneNumber: string | null;
  readonly profileImageUrl: string | null;

  private constructor(props: RegisterUserProps) {
    if (!props.id) throw new Error('회원 ID가 필요합니다.');
    this.id = props.id;
    this.name = props.name ?? null;
    this.email = props.email ?? null;
    this.phoneNumber = props.phoneNumber ?? null;
    this.profileImageUrl = props.profileImageUrl ?? null;
  }

  static register(props: RegisterUserProps) {
    return new User(props);
  }
}
