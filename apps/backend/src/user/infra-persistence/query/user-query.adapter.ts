import { eq, sql } from 'drizzle-orm';
import {
  users,
  interests,
  userInterests,
  socialAccounts,
} from '../../../app/schema';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import type {
  UserQueryPort,
  ProfileRow,
  FollowRow,
} from '../../application/outbound/user-query.port';
import type { FollowQuery } from '../../application';

function viewer(viewerId: string) {
  return sql`jsonb_build_object(
    'isMe', u.id = ${viewerId},
    'isFollowing', EXISTS(
      SELECT FROM user_follows v WHERE v.follower_id = ${viewerId} AND v.followee_id = u.id
    )
  )`;
}

@Injectable()
export class UserQueryAdapter implements UserQueryPort {
  constructor(private readonly db: Database) {}
  async findAccount(userId: string): ReturnType<UserQueryPort['findAccount']> {
    const [account] = await this.db.client
      .select({ provider: socialAccounts.provider, email: users.email })
      .from(users)
      .innerJoin(socialAccounts, eq(users.id, socialAccounts.userId))
      .where(eq(users.id, userId));
    if (!account) return null;
    const { provider, email } = account;
    if (provider !== 'apple' && provider !== 'kakao') return null;
    return { provider, email };
  }
  async findProfile(userId: string, viewerId: string) {
    // 각 집계를 독립적으로 계산해 관심사·브랜드 수에 따라 관계 수가 중복되지 않는다.
    const { rows } = await this.db.client.execute<ProfileRow>(sql`
      SELECT u.id AS "userId", u.nickname, u.profile_image_url AS "profileImageUrl",
        array_remove(array_prepend(u.profile_image_url, u.additional_profile_image_urls), NULL) AS "profileImageUrls",
        u.profile_image_object_keys AS "profileImageObjectKeys",
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', i.id, 'name', i.name, 'sortOrder', i.sort_order
          ) ORDER BY i.sort_order, i.id)
          FROM user_interests ui JOIN interests i ON i.id = ui.interest_id
          WHERE ui.user_id = u.id
        ), '[]') AS interests,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', b.id, 'name', b.name, 'sortOrder', b.sort_order
          ) ORDER BY b.sort_order, b.id)
          FROM user_preferred_brands ub JOIN brands b ON b.id = ub.brand_id
          WHERE ub.user_id = u.id
        ), '[]') AS "preferredBrands",
        (SELECT count(*)::int FROM posts WHERE user_id = u.id AND deleted_at IS NULL) AS "postCount",
        (SELECT count(*)::int FROM user_follows WHERE followee_id = u.id) AS "followerCount",
        (SELECT count(*)::int FROM user_follows WHERE follower_id = u.id) AS "followingCount",
        ${viewer(viewerId)} AS viewer
      FROM users u WHERE u.id = ${userId}
    `);
    return rows[0] ?? null;
  }
  async listFollows({
    targetId,
    viewerId,
    direction,
    after,
    limit,
  }: FollowQuery) {
    const followers = direction === 'followers';
    const owner = followers ? sql`f.followee_id` : sql`f.follower_id`;
    const member = followers ? sql`f.follower_id` : sql`f.followee_id`;
    const boundary = after
      ? sql`AND (f.created_at,${member}) < (${after.createdAt}::timestamptz,${after.userId}::uuid)`
      : sql.empty();
    // 대상 회원이 없으면 0행, 관계만 없으면 빈 배열을 반환한다. 커서는 DB의 마이크로초를 보존한다.
    const { rows } = await this.db.client.execute<{ items: FollowRow[] }>(sql`
      SELECT COALESCE((
        SELECT jsonb_agg(page ORDER BY page."createdAt" DESC, page."userId" DESC)
        FROM (
          SELECT u.id AS "userId", u.nickname, u.profile_image_url AS "profileImageUrl",
            u.profile_image_object_keys[1] AS "photoKey", ${viewer(viewerId)} AS viewer,
            to_char(f.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
          FROM user_follows f JOIN users u ON u.id = ${member}
          WHERE ${owner} = target.id ${boundary}
          ORDER BY f.created_at DESC NULLS LAST, ${member} DESC NULLS LAST
          LIMIT ${limit + 1}
        ) page
      ), '[]') AS items
      FROM users target WHERE target.id = ${targetId}
    `);
    return rows[0]?.items ?? null;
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
