import type { InterestResult } from '../../../interest/application';
import type { MyProfileResult } from '../inbound/dto/get-my-profile.dto';
export abstract class UserQueryPort {
  abstract findProfile(userId: string): Promise<MyProfileResult | null>;
  abstract listInterests(userId: string): Promise<InterestResult[]>;
}
