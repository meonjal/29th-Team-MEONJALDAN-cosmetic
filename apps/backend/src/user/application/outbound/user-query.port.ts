import type { InterestResult } from '../../../interest/application';
import type { MyProfileResult } from '../inbound/dto/get-my-profile.dto';
import type {
  FollowListItem,
  FollowQuery,
  ProfileViewer,
  MyAccount,
} from '../inbound/dto/member-query.dto';
export type ProfileRow = MyProfileResult & { viewer: ProfileViewer };
export type FollowRow = FollowListItem & {
  createdAt: string;
  photoKey: string | null;
};
export abstract class UserQueryPort {
  abstract findProfile(
    userId: string,
    viewerId: string,
  ): Promise<ProfileRow | null>;
  abstract listFollows(query: FollowQuery): Promise<FollowRow[] | null>;
  abstract findAccount(
    userId: string,
  ): Promise<{ provider: MyAccount['provider']; email: string | null } | null>;
  abstract listInterests(userId: string): Promise<InterestResult[]>;
}
