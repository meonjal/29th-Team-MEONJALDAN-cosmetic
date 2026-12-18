import type { FollowPair } from '../../domain/follow-pair';

export abstract class UserFollowCommandPort {
  abstract add(pair: FollowPair): Promise<boolean>;
  abstract remove(pair: FollowPair): Promise<boolean>;
}
