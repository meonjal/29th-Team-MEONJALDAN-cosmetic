import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { ProfileUserNotFound } from '../../application/inbound/user.errors';
import {
  InvalidProfile,
  type ProfilePreferences,
} from '../../domain/profile-preferences';
import type { UserCommandPort } from '../../application/outbound/user-command.port';
import type { User } from '../../domain/user';
import { UserEntity } from './user.entity';
import { UserMapper } from './user.mapper';

@Injectable()
export class UserCommandAdapter implements UserCommandPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}

  async replaceProfile(
    userId: string,
    profile: ProfilePreferences,
  ): Promise<string[]> {
    const manager = this.host.tx;
    const users = manager.getRepository(UserEntity);
    const current = await users.findOne({
      where: { id: userId },
      select: { id: true, profileImageUrl: true, profileImageObjectKeys: true },
      lock: { mode: 'pessimistic_write' },
    });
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
        await manager.query(
          'SELECT 1 FROM retired_profile_photos WHERE object_key=ANY($1::text[]) LIMIT 1',
          [next],
        )
      ).length
    )
      throw new InvalidProfile(
        '삭제한 사진은 다시 업로드해 주세요.',
        'profileImageObjectKeys',
      );
    const removed = previous.filter((key) => !next.includes(key));
    await users.update(userId, {
      nickname: profile.nickname,
      profileImageUrl: profile.profileImageUrl,
      additionalProfileImageUrls: profile.additionalProfileImageUrls?.slice(),
      profileImageObjectKeys: [...next],
    });
    if (removed.length)
      await manager.query(
        'INSERT INTO retired_profile_photos(user_id,object_key) SELECT $1,unnest($2::text[])',
        [userId, removed],
      );
    await manager.query('DELETE FROM user_interests WHERE user_id=$1', [
      userId,
    ]);
    try {
      await manager.query(
        'INSERT INTO user_interests (user_id, interest_id) SELECT $1, id FROM unnest($2::uuid[]) AS ids(id) ORDER BY id',
        [userId, profile.interestIds],
      );
      if (profile.preferredBrandIds !== undefined) {
        await manager.query(
          'DELETE FROM user_preferred_brands WHERE user_id=$1',
          [userId],
        );
        await manager.query(
          'INSERT INTO user_preferred_brands (user_id, brand_id) SELECT $1, id FROM unnest($2::uuid[]) AS ids(id) ORDER BY id',
          [userId, profile.preferredBrandIds],
        );
      }
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        'code' in error.driverError &&
        error.driverError.code === '23503' &&
        'constraint' in error.driverError &&
        typeof error.driverError.constraint === 'string' &&
        [
          'user_interests_interest_fk',
          'user_preferred_brands_brand_fk',
        ].includes(error.driverError.constraint)
      )
        throw new InvalidProfile(
          '존재하지 않는 관심사 또는 브랜드입니다.',
          error.driverError.constraint === 'user_interests_interest_fk'
            ? 'interestIds'
            : 'preferredBrandIds',
        );
      throw error;
    }
    return removed;
  }

  async insert(user: User) {
    await this.host.tx
      .getRepository(UserEntity)
      .insert(UserMapper.toEntity(user));
  }
}
