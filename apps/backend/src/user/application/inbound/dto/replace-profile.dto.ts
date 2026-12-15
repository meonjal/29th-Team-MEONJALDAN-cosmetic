import { ProfilePreferences } from '../../../domain/profile-preferences';
export class ReplaceProfileCommand {
  readonly profile: ProfilePreferences;
  constructor(
    readonly userId: string,
    nickname: string,
    profileImageUrl: string | undefined,
    interestIds: readonly string[],
    preferredBrandIds?: readonly string[],
    profileImageUrls?: readonly string[],
    profileImageObjectKeys?: readonly string[],
  ) {
    this.profile = ProfilePreferences.select(
      nickname,
      profileImageUrl,
      interestIds,
      preferredBrandIds,
      profileImageUrls,
      profileImageObjectKeys,
    );
  }
}
