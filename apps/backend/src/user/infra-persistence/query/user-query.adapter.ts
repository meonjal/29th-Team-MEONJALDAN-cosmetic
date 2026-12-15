import { eq, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import {
  users,
  brands,
  interests,
  userInterests,
  userPreferredBrands,
} from '../../../app/schema';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import type { UserQueryPort } from '../../application/outbound/user-query.port';
@Injectable()
export class UserQueryAdapter implements UserQueryPort {
  constructor(private readonly db: Database) {}
  async findProfile(userId: string) {
    const db = this.db.client;
    const selectedInterests = db
      .select({
        kind: sql<string>`'interest'`.as('kind'),
        id: interests.id,
        name: interests.name,
        sortOrder: interests.sortOrder,
      })
      .from(userInterests)
      .innerJoin(interests, eq(interests.id, userInterests.interestId))
      .where(eq(userInterests.userId, userId));
    const selectedBrands = db
      .select({
        kind: sql<string>`'brand'`.as('kind'),
        id: brands.id,
        name: brands.name,
        sortOrder: brands.sortOrder,
      })
      .from(userPreferredBrands)
      .innerJoin(brands, eq(brands.id, userPreferredBrands.brandId))
      .where(eq(userPreferredBrands.userId, userId));
    const entry = unionAll(selectedInterests, selectedBrands).as('entry');
    const rows = await db
      .select({
        nickname: users.nickname,
        profileImageUrl: users.profileImageUrl,
        additionalProfileImageUrls: users.additionalProfileImageUrls,
        profileImageObjectKeys: users.profileImageObjectKeys,
        kind: entry.kind,
        id: entry.id,
        name: entry.name,
        sortOrder: entry.sortOrder,
      })
      .from(users)
      .leftJoin(entry, sql`true`)
      .where(eq(users.id, userId))
      .orderBy(entry.kind, entry.sortOrder, entry.id);
    if (!rows.length) return null;
    const { nickname, profileImageUrl, additionalProfileImageUrls } = rows[0];
    const selected = (kind: string) =>
      rows.flatMap(({ kind: itemKind, id, name, sortOrder }) =>
        kind === itemKind && id !== null && name !== null && sortOrder !== null
          ? [{ id, name, sortOrder }]
          : [],
      );
    return {
      nickname,
      profileImageUrl,
      profileImageUrls:
        profileImageUrl === null
          ? []
          : [
              profileImageUrl,
              ...additionalProfileImageUrls.filter(
                (url): url is string => url !== null,
              ),
            ],
      profileImageObjectKeys: rows[0].profileImageObjectKeys.filter(
        (x): x is string => x !== null,
      ),
      interests: selected('interest'),
      preferredBrands: selected('brand'),
    };
  }
  listInterests(userId: string) {
    return this.db.client
      .select({
        id: interests.id,
        name: interests.name,
        sortOrder: interests.sortOrder,
      })
      .from(userInterests)
      .innerJoin(interests, eq(interests.id, userInterests.interestId))
      .where(eq(userInterests.userId, userId))
      .orderBy(interests.sortOrder, interests.id);
  }
}
