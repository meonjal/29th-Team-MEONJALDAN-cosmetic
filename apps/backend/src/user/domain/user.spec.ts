import { User } from './user';

describe('회원 프로필 생성', () => {
  it('제공하지 않은 메타데이터는 비워 둔다', () => {
    const user = User.register({ id: 'id' });
    expect(user).toMatchObject({
      name: null,
      email: null,
      phoneNumber: null,
      profileImageUrl: null,
    });
  });

  it('회원 ID가 없으면 생성할 수 없다', () => {
    expect(() => User.register({ id: '' })).toThrow();
  });
});
