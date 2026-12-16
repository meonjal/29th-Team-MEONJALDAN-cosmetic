import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { eq, inArray } from 'drizzle-orm';
import { constraintName } from '../../../app/persistence.module';
import {
  ProfileNicknameTaken,
  ProfileUserNotFound,
} from '../../application/inbound/user.errors';
import {
  InvalidProfile,
  type ProfilePreferences,
} from '../../domain/profile-preferences';
import type { UserCommandPort } from '../../application/outbound/user-command.port';
import type { User } from '../../domain/user';
import {
  users,
  storageObjectDeletions,
  userInterests,
  userPreferredBrands,
} from '../../../app/schema';
import { UserMapper } from './user.mapper';

@Injectable()
export class UserCommandAdapter implements UserCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async replaceProfile(
    userId: string,
    profile: ProfilePreferences,
  ): Promise<string[]> {
    const manager = this.host.tx;

    const [current] = await manager
      .select({
        profileImageUrl: users.profileImageUrl,
        profileImageObjectKeys: users.profileImageObjectKeys,
      })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!current) throw new ProfileUserNotFound();
    const previous = current.profileImageObjectKeys ?? [];
    const next =
      profile.profileImageObjectKeys ??
      (profile.additionalProfileImageUrls !== undefined
        ? []
        : current.profileImageUrl === null
          ? previous.slice(1)
          : previous);

    if (
      next.length &&
      (
        await manager
          .select({ key: storageObjectDeletions.key })
          .from(storageObjectDeletions)
          .where(inArray(storageObjectDeletions.key, [...next]))
          .limit(1)
      ).length
    )
      throw new InvalidProfile(
        '삭제한 사진은 다시 업로드해 주세요.',
        'profileImageObjectKeys',
      );
    const removed = previous.filter((key) => !next.includes(key));
    try {
      await manager
        .update(users)
        .set({
          nickname: profile.nickname,
          profileImageUrl: profile.profileImageUrl,
          additionalProfileImageUrls:
            profile.additionalProfileImageUrls?.slice(),
          profileImageObjectKeys: [...next],
        })
        .where(eq(users.id, userId));
    } catch (error) {
      if (constraintName(error, '23505') === 'users_nickname_lower_unique')
        throw new ProfileNicknameTaken();
      throw error;
    }
    if (removed.length)
      await manager
        .insert(storageObjectDeletions)
        .values(removed.map((key) => ({ userId, key })));
    await manager.delete(userInterests).where(eq(userInterests.userId, userId));
    try {
      await manager
        .insert(userInterests)
        .values(
          [...profile.interestIds]
            .sort()
            .map((interestId) => ({ userId, interestId })),
        );
      if (profile.preferredBrandIds !== undefined) {
        await manager
          .delete(userPreferredBrands)
          .where(eq(userPreferredBrands.userId, userId));
        if (profile.preferredBrandIds.length)
          await manager
            .insert(userPreferredBrands)
            .values(
              [...profile.preferredBrandIds]
                .sort()
                .map((brandId) => ({ userId, brandId })),
            );
      }
    } catch (error) {
      const constraint = constraintName(error, '23503');
      if (
        constraint === 'user_interests_interest_fk' ||
        constraint === 'user_preferred_brands_brand_fk'
      )
        throw new InvalidProfile(
          '존재하지 않는 관심사 또는 브랜드입니다.',
          constraint === 'user_interests_interest_fk'
            ? 'interestIds'
            : 'preferredBrandIds',
        );
      throw error;
    }
    return removed;
  }
  async insert(user: User) {
    await this.host.tx.insert(users).values(UserMapper.toEntity(user));
  }
}
