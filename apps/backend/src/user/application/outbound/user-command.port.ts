import type { User } from '../../domain/user';
import type { ProfilePreferences } from '../../domain/profile-preferences';

export abstract class UserCommandPort {
  abstract replaceProfile(
    userId: string,
    profile: ProfilePreferences,
  ): Promise<string[]>;
  abstract insert(user: User): Promise<void>;
}
