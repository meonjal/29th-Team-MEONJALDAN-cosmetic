export class InvalidProfile extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export class ProfilePreferences {
  readonly nickname: string;
  readonly profileImageUrl: string | null;
  readonly interestIds: readonly string[];

  private constructor(
    nickname: string,
    profileImageUrl: string | null,
    ids: readonly string[],
    readonly preferredBrandIds?: readonly string[],
    readonly additionalProfileImageUrls?: readonly string[],
    readonly profileImageObjectKeys?: readonly string[],
  ) {
    this.nickname = nickname;
    this.profileImageUrl = profileImageUrl;
    this.interestIds = Object.freeze([...ids]);
  }

  static select(
    nickname: string,
    profileImageUrl: string | undefined,
    interestIds: readonly string[],
    preferredBrandIds?: readonly string[],
    profileImageUrls?: readonly string[],
    profileImageObjectKeys?: readonly string[],
  ) {
    if (
      typeof nickname !== 'string' ||
      !/^[가-힣a-zA-Z0-9]{2,12}$/.test(nickname)
    )
      throw new InvalidProfile(
        '별명은 한글, 영문, 숫자 2~12자로 입력하세요.',
        'nickname',
      );
    if (
      [profileImageUrl, profileImageUrls, profileImageObjectKeys].filter(
        (x) => x !== undefined,
      ).length !== 1
    )
      throw new InvalidProfile(
        '사진 키 목록 또는 기존 사진 URL 입력 중 한 가지만 보내세요.',
      );
    if (
      profileImageUrls !== undefined &&
      (!Array.isArray(profileImageUrls) || profileImageUrls.length > 5)
    )
      throw new InvalidProfile(
        '프로필 사진은 최대 5장까지 저장할 수 있습니다.',
        'profileImageUrls',
      );
    if (
      profileImageObjectKeys !== undefined &&
      (!Array.isArray(profileImageObjectKeys) ||
        profileImageObjectKeys.length > 5 ||
        new Set(profileImageObjectKeys).size !== profileImageObjectKeys.length)
    )
      throw new InvalidProfile(
        '서로 다른 사진 키를 최대 5개 보내세요.',
        'profileImageObjectKeys',
      );
    const images =
      profileImageObjectKeys === undefined
        ? (profileImageUrls ?? [profileImageUrl])
        : [];
    for (const url of images) {
      if (
        typeof url !== 'string' ||
        !/^https?:\/\//i.test(url) ||
        /[\s\p{Cc}]/u.test(url) ||
        !URL.canParse(url)
      )
        throw new InvalidProfile(
          '프로필 이미지에는 HTTP(S) URL이 필요합니다.',
          profileImageUrls === undefined
            ? 'profileImageUrl'
            : 'profileImageUrls',
        );
      const image = new URL(url);
      if (
        !image.hostname ||
        image.username ||
        image.password ||
        image.searchParams.has('X-Amz-Signature')
      )
        throw new InvalidProfile(
          '프로필 이미지 URL이 올바르지 않습니다.',
          profileImageUrls === undefined
            ? 'profileImageUrl'
            : 'profileImageUrls',
        );
    }
    if (!Array.isArray(interestIds) || !interestIds.length)
      throw new InvalidProfile('관심사를 1개 이상 선택하세요.', 'interestIds');
    const normalize = (
      values: readonly string[],
      label: string,
      field: string,
    ) => {
      if (!Array.isArray(values))
        throw new InvalidProfile(label + ' 목록이 필요합니다.', field);
      const ids = values.map((id: unknown) => {
        if (
          typeof id !== 'string' ||
          !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(
            id,
          )
        )
          throw new InvalidProfile(label + ' ID가 올바르지 않습니다.', field);
        return id.toLowerCase();
      });
      if (new Set(ids).size !== ids.length)
        throw new InvalidProfile(label + ' 선택이 중복되었습니다.', field);
      return Object.freeze(ids);
    };
    return new ProfilePreferences(
      nickname,
      profileImageUrls === undefined
        ? (profileImageUrl ?? null)
        : (profileImageUrls[0] ?? null),
      normalize(interestIds, '관심사', 'interestIds'),
      preferredBrandIds === undefined
        ? undefined
        : normalize(preferredBrandIds, '브랜드', 'preferredBrandIds'),
      profileImageObjectKeys !== undefined
        ? []
        : profileImageUrls === undefined
          ? undefined
          : Object.freeze(profileImageUrls.slice(1)),
      profileImageObjectKeys === undefined
        ? undefined
        : Object.freeze([...profileImageObjectKeys]),
    );
  }
}
