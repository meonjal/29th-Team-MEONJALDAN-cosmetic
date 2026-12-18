export class FollowUserCommand {
  constructor(
    readonly userId: string,
    readonly targetUserId: string,
  ) {}
}

export abstract class UserFollowUseCase {
  abstract follow(command: FollowUserCommand): Promise<void>;
  abstract unfollow(command: FollowUserCommand): Promise<void>;
}
