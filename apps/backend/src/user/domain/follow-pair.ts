export class SelfFollowNotAllowed extends Error {}

export class FollowPair {
  private constructor(
    readonly followerId: string,
    readonly followeeId: string,
  ) {}

  static create(userId: string, targetUserId: string) {
    const followerId = userId.toLowerCase();
    const followeeId = targetUserId.toLowerCase();
    if (followerId === followeeId) throw new SelfFollowNotAllowed();
    return new FollowPair(followerId, followeeId);
  }
}
