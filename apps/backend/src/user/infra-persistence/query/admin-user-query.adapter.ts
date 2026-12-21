import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import type {
  AdminUserDetail,
  AdminUserSearch,
  AdminUserSummary,
} from '../../application';
import type { AdminUserQueryPort } from '../../application/outbound/admin-user-query.port';
import { maskEmail } from '../../domain/masked-email';

const summary = sql`u.id AS "userId",u.nickname,a.provider,
 to_char(c.accepted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "joinedAt"`;
const members = sql`FROM users u LEFT JOIN user_consents c ON c.user_id=u.id
 LEFT JOIN social_accounts a ON a.user_id=u.id`;
export function adminUsersSql({
  userId,
  query,
  provider,
  joinedFrom,
  joinedTo,
  after,
  limit,
}: AdminUserSearch) {
  const providerJoin = provider
    ? sql`JOIN social_accounts a ON a.user_id=u.id`
    : sql``;
  const filters = sql`
 ${userId ? sql`AND u.id=${userId}` : sql``}
 ${provider ? sql`AND a.provider=${provider}` : sql``}
 ${query ? sql`AND lower(u.nickname COLLATE "C") LIKE ${'%' + query.replace(/[!%_]/g, '!$&') + '%'} ESCAPE '!'` : sql``}`;
  // 가입 기록이 있는 구간에서는 복합 인덱스 순서로 필요한 행까지만 읽는다.
  const known = sql`SELECT u.id,c.accepted_at FROM user_consents c JOIN users u ON u.id=c.user_id
 ${providerJoin}
 WHERE true ${filters}
 ${joinedFrom ? sql`AND c.accepted_at >= (${joinedFrom}::date::timestamp AT TIME ZONE 'Asia/Seoul')` : sql``}
 ${joinedTo ? sql`AND c.accepted_at < ((${joinedTo}::date+1)::timestamp AT TIME ZONE 'Asia/Seoul')` : sql``}
 ${after?.joinedAt === null ? sql`AND false` : after ? sql`AND (c.accepted_at,c.user_id)<(${after.joinedAt}::timestamptz,${after.userId}::uuid)` : sql``}
 ORDER BY c.accepted_at DESC NULLS LAST,c.user_id DESC NULLS LAST LIMIT ${limit}`;
  // 날짜 필터가 없을 때만 남은 자리에 가입 시각 미상 회원을 이어 붙인다.
  const missing =
    joinedFrom || joinedTo
      ? sql``
      : sql`UNION ALL (
 SELECT u.id,NULL::timestamptz FROM users u
 ${providerJoin}
 WHERE NOT EXISTS(SELECT FROM user_consents c WHERE c.user_id=u.id) ${filters}
 ${after?.joinedAt === null ? sql`AND u.id<${after.userId}` : sql``}
 ORDER BY u.id DESC LIMIT (${limit}-(SELECT count(*) FROM known)))`;
  return sql`WITH known AS MATERIALIZED (${known}),page AS (SELECT * FROM known ${missing})
 SELECT ${summary} FROM page c JOIN users u ON u.id=c.id LEFT JOIN social_accounts a ON a.user_id=u.id
 ORDER BY c.accepted_at DESC NULLS LAST,c.id DESC`;
}
export function adminUserSql(id: string) {
  return sql`SELECT ${summary},
 CASE WHEN a.user_id IS NOT NULL THEN u.email END AS email,
 (u.profile_image_url IS NOT NULL)::int+cardinality(u.additional_profile_image_urls)+cardinality(u.profile_image_object_keys) AS "profilePhotoCount",
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'sortOrder',i.sort_order) ORDER BY i.sort_order,i.id)
 FROM user_interests ui JOIN interests i ON i.id=ui.interest_id WHERE ui.user_id=u.id),'[]') AS interests,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'sortOrder',b.sort_order) ORDER BY b.sort_order,b.id)
 FROM user_preferred_brands ub JOIN brands b ON b.id=ub.brand_id WHERE ub.user_id=u.id),'[]') AS "preferredBrands",
 (SELECT count(*)::int FROM posts WHERE user_id=u.id AND deleted_at IS NULL) AS "postCount",
 (SELECT count(*)::int FROM post_comments pc JOIN posts p ON p.id=pc.post_id
 WHERE pc.user_id=u.id AND pc.deleted_at IS NULL AND p.deleted_at IS NULL) AS "commentCount",
 (SELECT count(*)::int FROM user_follows WHERE followee_id=u.id) AS "followerCount",
 (SELECT count(*)::int FROM user_follows WHERE follower_id=u.id) AS "followingCount"
 ${members} WHERE u.id=${id}`;
}
@Injectable()
export class AdminUserQueryAdapter implements AdminUserQueryPort {
  constructor(private readonly db: Database) {}
  async findPage(search: AdminUserSearch) {
    return (
      await this.db.client.execute<AdminUserSummary>(adminUsersSql(search))
    ).rows;
  }
  async findOne(id: string) {
    const [row] = (
      await this.db.client.execute<
        Omit<AdminUserDetail, 'maskedEmail'> & { email: string | null }
      >(adminUserSql(id))
    ).rows;
    if (!row) return null;
    const { email, ...detail } = row;
    return { ...detail, maskedEmail: maskEmail(email) };
  }
}
