import type { ReplaceProfileCommand } from './dto/replace-profile.dto';
import type { MyProfileResult } from './dto/get-my-profile.dto';
import type { InterestResult } from '../../../interest/application';
import type { InitialProfile } from '../../domain/user.props';
import type {
  PublicProfile,
  FollowPage,
  FollowQuery,
  MyAccount,
} from './dto/member-query.dto';
export abstract class UserUseCase {
  abstract getPublicProfile(
    userId: string,
    viewerId: string,
  ): Promise<PublicProfile>;
  abstract listFollows(query: FollowQuery): Promise<FollowPage>;
  abstract getMyAccount(userId: string): Promise<MyAccount>;
  abstract getMyProfile(userId: string): Promise<MyProfileResult>;
  abstract replaceProfile(command: ReplaceProfileCommand): Promise<void>;
  abstract listMyInterests(userId: string): Promise<InterestResult[]>;
  abstract createProfile(profile: InitialProfile): Promise<string>;
}
