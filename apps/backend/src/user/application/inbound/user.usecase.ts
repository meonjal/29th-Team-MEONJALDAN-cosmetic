import type { ReplaceProfileCommand } from './dto/replace-profile.dto';
import type { MyProfileResult } from './dto/get-my-profile.dto';
import type { InterestResult } from '../../../interest/application';
import type { InitialProfile } from '../../domain/user.props';
export abstract class UserUseCase {
  abstract getMyProfile(userId: string): Promise<MyProfileResult>;
  abstract replaceProfile(command: ReplaceProfileCommand): Promise<void>;
  abstract listMyInterests(userId: string): Promise<InterestResult[]>;
  abstract createProfile(profile: InitialProfile): Promise<string>;
}
