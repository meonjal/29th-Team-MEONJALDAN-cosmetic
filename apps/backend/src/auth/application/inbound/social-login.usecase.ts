import type {
  SocialLoginCommand,
  SocialLoginResult,
} from './dto/social-login.dto';
export abstract class SocialLoginUseCase {
  abstract socialLogin(command: SocialLoginCommand): Promise<SocialLoginResult>;
}
