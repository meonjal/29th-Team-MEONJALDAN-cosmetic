import type { FollowPair } from '../../domain/follow-pair';

export abstract class UserFollowCommandPort {
  abstract add(pair: FollowPair): Promise<void>;
  abstract remove(pair: FollowPair): Promise<void>;
}
