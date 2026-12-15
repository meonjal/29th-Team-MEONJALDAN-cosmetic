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
  async getMyProfile(userId: string) {
    const profile = await this.queries.findProfile(userId);
    if (!profile) throw new ProfileUserNotFound();
    const urls = [
      ...profile.profileImageUrls,
      ...(await this.photos.readUrls(userId, profile.profileImageObjectKeys)),
    ];
    return {
      ...profile,
      profileImageUrls: urls,
      profileImageUrl: urls[0] ?? null,
    };
  }
}
