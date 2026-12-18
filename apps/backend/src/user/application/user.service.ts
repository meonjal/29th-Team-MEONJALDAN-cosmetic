import { maskEmail } from '../domain/masked-email';
import { AccountNotFound, type FollowQuery } from './index';
import type { InitialProfile } from '../domain/user.props';
import { ProfilePhotosUseCase } from './inbound/profile-photos.usecase';
import { ProfilePhotoCleanup } from './profile-photo-cleanup';
import { Injectable } from '@nestjs/common';
import type { ReplaceProfileCommand, UserUseCase } from './index';
import { UserTx } from './user.tx';
import { UserQueryPort } from './outbound/user-query.port';
import { ProfileUserNotFound } from './inbound/user.errors';

@Injectable()
export class UserService implements UserUseCase {
  constructor(
    private readonly tx: UserTx,
    private readonly queries: UserQueryPort,
    private readonly photos: ProfilePhotosUseCase,
    private readonly cleanup: ProfilePhotoCleanup,
  ) {}

  createProfile(profile: InitialProfile) {
    return this.tx.createProfile(profile);
  }
  async replaceProfile(command: ReplaceProfileCommand) {
    if (command.profile.profileImageObjectKeys)
      await this.photos.verifyUploaded(
        command.userId,
        command.profile.profileImageObjectKeys,
      );
    const removed = await this.tx.replaceProfile(command);
    await this.cleanup.process(removed);
  }
  listMyInterests(userId: string) {
    return this.queries.listInterests(userId);
  }

  async getMyAccount(userId: string) {
    const account = await this.queries.findAccount(userId);
    if (!account) throw new AccountNotFound();
    return {
      provider: account.provider,
      maskedEmail: maskEmail(account.email),
    };
  }
  async getMyProfile(userId: string) {
    const { profile, keys } = await this.profile(userId, userId);
    return { ...profile, profileImageObjectKeys: keys };
  }
  async getPublicProfile(userId: string, viewerId: string) {
    const { profile, viewer } = await this.profile(userId, viewerId);
    return { ...profile, viewer };
  }
  private async profile(userId: string, viewerId: string) {
    const row = await this.queries.findProfile(userId, viewerId);
    if (!row) throw new ProfileUserNotFound();
    const { profileImageObjectKeys: keys, viewer } = row;
    const urls = [
      ...row.profileImageUrls,
      ...(await this.photos.readUrls(row.userId, keys)),
    ];
    return {
      keys,
      viewer,
      profile: {
        userId: row.userId,
        nickname: row.nickname,
        profileImageUrl: urls[0] ?? null,
        profileImageUrls: urls,
        interests: row.interests,
        preferredBrands: row.preferredBrands,
        postCount: row.postCount,
        followerCount: row.followerCount,
        followingCount: row.followingCount,
      },
    };
  }
  async listFollows(query: FollowQuery) {
    const rows = await this.queries.listFollows(query);
    if (!rows) throw new ProfileUserNotFound();
    const last = rows[query.limit - 1];
    const next =
      rows.length > query.limit
        ? { createdAt: last.createdAt, userId: last.userId }
        : null;
    const items = await Promise.all(
      rows
        .slice(0, query.limit)
        .map(
          async ({ userId, nickname, profileImageUrl, photoKey, viewer }) => ({
            userId,
            nickname,
            viewer,
            profileImageUrl:
              profileImageUrl ??
              (photoKey
                ? (await this.photos.readUrls(userId, [photoKey]))[0]
                : null),
          }),
        ),
    );
    return { items, next };
  }
}
