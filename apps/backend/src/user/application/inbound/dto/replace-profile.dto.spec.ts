import { ReplaceProfileCommand } from './replace-profile.dto';
import { randomUUID } from 'node:crypto';

describe('마이페이지 프로필 입력', () => {
  const userId = randomUUID(),
    interest = randomUUID();
  it('사진 목록의 모든 URL과 5장 상한을 검증한다', () => {
    const photo = 'https://example.org/1.jpg';
    const select = (urls: string[]) =>
      new ReplaceProfileCommand(
        userId,
        '갤러리',
        undefined,
        [interest],
        undefined,
        urls,
      ).profile;
    expect(select([]).profileImageUrl).toBeNull();
    expect(select([photo]).profileImageUrl).toBe(photo);
    expect(() => select(Array(6).fill(photo))).toThrow();
    expect(() => select([photo, 'file:///photo'])).toThrow();
  });
  it('서로 다른 관심사가 최소 하나 있어야 한다', () => {
    for (const ids of [[], [interest, interest.toUpperCase()], ['wrong']]) {
      expect(
        () =>
          new ReplaceProfileCommand(
            userId,
            '오늘의립',
            'https://example.org/me.jpg',
            ids,
          ),
      ).toThrow();
    }
  });
  it('브랜드 생략과 전체 해제를 구분하고 UUID 중복을 거절한다', () => {
    const command = (brands?: string[]) =>
      new ReplaceProfileCommand(
        userId,
        '오늘의립',
        'https://example.org/me.jpg',
        [interest],
        brands,
      );
    const brand = randomUUID();
    expect(command().profile.preferredBrandIds).toBeUndefined();
    expect(command([]).profile.preferredBrandIds).toEqual([]);
    expect(command([brand.toUpperCase()]).profile.preferredBrandIds).toEqual([
      brand,
    ]);
    expect(() => command([brand, brand.toUpperCase()])).toThrow();
  });
  it('2~12자 별명의 영문 대소문자를 보존한다', () => {
    for (const nickname of ['가A', '뷰티Look123456']) {
      const command = new ReplaceProfileCommand(
        userId,
        nickname,
        'https://a.co/p',
        [interest],
      );
      expect(command.profile.nickname).toBe(nickname);
    }
  });
  it('별명과 이미지 URL을 검증한다', () => {
    for (const [nickname, url] of [
      ['뷰티Look1234567', 'https://a.co/p'],
      ['뷰티!', 'https://a.co/p'],
      ['a', 'https://a.co/p'],
      ['공백 포함', 'https://a.co/p'],
      ['오늘의립', 'javascript:alert(1)'],
    ]) {
      expect(
        () => new ReplaceProfileCommand(userId, nickname, url, [interest]),
      ).toThrow();
    }
  });
});
