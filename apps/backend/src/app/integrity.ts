import type { Pool } from 'pg';

// Stable order matches the design's relation numbers. Never derive this list
// from pg_constraint after the physical constraints are gone.
const definitions = [
  [
    'admin_login_histories_actor_id_admins_id_fk',
    'admin_login_histories',
    'actor_id',
    'admins',
    'NO ACTION',
  ],
  [
    'admin_login_histories_admin_id_admins_id_fk',
    'admin_login_histories',
    'admin_id',
    'admins',
    'NO ACTION',
  ],
  [
    'admin_sessions_admin_id_admins_id_fk',
    'admin_sessions',
    'admin_id',
    'admins',
    'NO ACTION',
  ],
  [
    'in_app_notifications_actor_user_id_users_id_fk',
    'in_app_notifications',
    'actor_user_id',
    'users',
    'CASCADE',
  ],
  [
    'in_app_notifications_comment_id_post_comments_id_fk',
    'in_app_notifications',
    'comment_id',
    'post_comments',
    'CASCADE',
  ],
  [
    'in_app_notifications_post_id_posts_id_fk',
    'in_app_notifications',
    'post_id',
    'posts',
    'CASCADE',
  ],
  [
    'in_app_notifications_recipient_user_id_users_id_fk',
    'in_app_notifications',
    'recipient_user_id',
    'users',
    'CASCADE',
  ],
  [
    'media_uploads_user_id_users_id_fk',
    'media_uploads',
    'user_id',
    'users',
    'NO ACTION',
  ],
  [
    'notification_settings_user_id_users_id_fk',
    'notification_settings',
    'user_id',
    'users',
    'CASCADE',
  ],
  ['post_bookmarks_post_fk', 'post_bookmarks', 'post_id', 'posts', 'NO ACTION'],
  ['post_bookmarks_user_fk', 'post_bookmarks', 'user_id', 'users', 'NO ACTION'],
  ['post_comments_post_fk', 'post_comments', 'post_id', 'posts', 'NO ACTION'],
  [
    'post_comments_user_id_users_id_fk',
    'post_comments',
    'user_id',
    'users',
    'NO ACTION',
  ],
  ['post_likes_post_fk', 'post_likes', 'post_id', 'posts', 'NO ACTION'],
  [
    'post_likes_user_id_users_id_fk',
    'post_likes',
    'user_id',
    'users',
    'NO ACTION',
  ],
  [
    'post_media_media_upload_id_media_uploads_id_fk',
    'post_media',
    'media_upload_id',
    'media_uploads',
    'NO ACTION',
  ],
  [
    'post_media_post_id_posts_id_fk',
    'post_media',
    'post_id',
    'posts',
    'NO ACTION',
  ],
  [
    'post_product_tags_post_id_posts_id_fk',
    'post_product_tags',
    'post_id',
    'posts',
    'NO ACTION',
  ],
  [
    'post_product_tags_product_variant_id_product_variants_id_fk',
    'post_product_tags',
    'product_variant_id',
    'product_variants',
    'RESTRICT',
  ],
  [
    'post_topics_interest_fk',
    'post_topics',
    'interest_id',
    'interests',
    'NO ACTION',
  ],
  ['post_topics_post_fk', 'post_topics', 'post_id', 'posts', 'CASCADE'],
  ['posts_user_id_users_id_fk', 'posts', 'user_id', 'users', 'NO ACTION'],
  [
    'product_categories_parent_type_fk',
    'product_categories',
    'parent_id,product_type',
    'product_categories',
    'NO ACTION',
  ],
  [
    'product_images_product_id_products_id_fk',
    'product_images',
    'product_id',
    'products',
    'NO ACTION',
  ],
  [
    'product_variants_product_id_products_id_fk',
    'product_variants',
    'product_id',
    'products',
    'NO ACTION',
  ],
  ['products_brand_fk', 'products', 'brand_id', 'brands', 'NO ACTION'],
  [
    'products_category_id_product_categories_id_fk',
    'products',
    'category_id',
    'product_categories',
    'NO ACTION',
  ],
  [
    'social_accounts_user_id_fkey',
    'social_accounts',
    'user_id',
    'users',
    'CASCADE',
  ],
  [
    'user_consents_user_id_fkey',
    'user_consents',
    'user_id',
    'users',
    'CASCADE',
  ],
  [
    'user_follows_followee_fk',
    'user_follows',
    'followee_id',
    'users',
    'CASCADE',
  ],
  [
    'user_follows_follower_fk',
    'user_follows',
    'follower_id',
    'users',
    'CASCADE',
  ],
  [
    'user_interests_interest_fk',
    'user_interests',
    'interest_id',
    'interests',
    'RESTRICT',
  ],
  [
    'user_interests_user_id_fkey',
    'user_interests',
    'user_id',
    'users',
    'CASCADE',
  ],
  [
    'user_preferred_brands_brand_fk',
    'user_preferred_brands',
    'brand_id',
    'brands',
    'RESTRICT',
  ],
  [
    'user_preferred_brands_user_id_fkey',
    'user_preferred_brands',
    'user_id',
    'users',
    'CASCADE',
  ],
  [
    'user_sessions_user_id_fkey',
    'user_sessions',
    'user_id',
    'users',
    'CASCADE',
  ],
] as const;

export const relations = definitions.map(
  ([name, child, columns, parent, action]) => {
    const keys = columns.split(',');
    const targets = keys.map((key, i) => (i === 0 ? 'id' : key));
    const match = keys
      .map((key, i) => `c.${key}=p.${targets[i]}`)
      .join(' AND ');
    return {
      name,
      child,
      keys,
      parent,
      action,
      match,
      definition: `FOREIGN KEY (${keys.join(', ')}) REFERENCES ${parent}(${targets.join(', ')})${action === 'NO ACTION' ? '' : ' ON DELETE ' + action}`,
      violations: `SELECT 1 FROM ${child} c WHERE ${keys.map((key) => 'c.' + key + ' IS NOT NULL').join(' AND ')} AND NOT EXISTS (SELECT FROM ${parent} p WHERE ${match})`,
    };
  },
);

const checks = [
  ...relations.map((r) => [r.name, r.violations]),
  [
    'missing_settings',
    'SELECT FROM users u WHERE NOT EXISTS (SELECT FROM notification_settings s WHERE s.user_id=u.id)',
  ],
  [
    'comment_activity',
    `SELECT FROM in_app_notifications n JOIN post_comments c ON n.comment_id=c.id
 WHERE (n.post_id,n.actor_user_id) IS DISTINCT FROM (c.post_id,c.user_id)`,
  ],
  [
    'media_owner',
    `SELECT FROM post_media m JOIN posts p ON p.id=m.post_id JOIN media_uploads u ON u.id=m.media_upload_id WHERE p.user_id<>u.user_id`,
  ],
  [
    'category_cycle',
    `WITH RECURSIVE ancestors(id,parent_id) AS (
 SELECT id,parent_id FROM product_categories UNION ALL
 SELECT p.id,p.parent_id FROM product_categories p JOIN ancestors a ON a.parent_id=p.id
 ) CYCLE id SET looping USING path SELECT FROM ancestors WHERE looping`,
  ],
];

// 0016 전환 검사는 위치 컬럼이 생기기 전 스키마에서도 실행된다.
const cutoverAuditSql = checks
  .map(
    ([name, query]) =>
      `SELECT '${name}' AS rule, count(*)::int AS violations FROM (${query}) invalid`,
  )
  .join(' UNION ALL ');
export const auditSql =
  cutoverAuditSql +
  ` UNION ALL
 SELECT 'deleted_comment_activity' AS rule,count(*)::int AS violations
 FROM in_app_notifications n JOIN post_comments c ON c.id=n.comment_id WHERE c.deleted_at IS NOT NULL
 UNION ALL
 SELECT 'post_tag_placement' AS rule, count(*)::int AS violations
 FROM post_product_tags t WHERE t.post_media_id IS NOT NULL AND NOT EXISTS (
 SELECT FROM post_media m JOIN media_uploads u ON u.id=m.media_upload_id
 JOIN posts p ON p.id=m.post_id
 WHERE m.id=t.post_media_id AND m.post_id=t.post_id AND p.user_id=u.user_id
 AND u.media_type='IMAGE' AND u.status='ATTACHED')`;
export const restoreSql = relations
  .map(
    (r) => `ALTER TABLE ${r.child} ADD CONSTRAINT ${r.name} ${r.definition};`,
  )
  .join('\n');

// Offline only. All identifiers below come from the fixed registry, never CLI input.
export async function removeParent(pool: Pool, table: string, id: string) {
  const refs = relations.filter((r) => r.parent === table);
  const parent = refs[0]?.parent;
  if (!parent) throw new Error('Unsupported parent');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query('SET LOCAL search_path=public, pg_temp');
    const tables = [...new Set([parent, ...refs.map((r) => r.child)])].sort();
    await client.query(
      `LOCK TABLE ${tables.join(',')} IN SHARE ROW EXCLUSIVE MODE`,
    );
    const exists = await client.query(
      `SELECT id FROM ${parent} WHERE id=$1 FOR UPDATE`,
      [id],
    );
    if (!exists.rowCount) throw new Error('Parent missing');
    for (const r of refs.filter((r) => r.action !== 'CASCADE')) {
      const found = await client.query(
        `SELECT 1 FROM ${r.child} c JOIN ${parent} p ON ${r.match} WHERE p.id=$1 LIMIT 1`,
        [id],
      );
      if (found.rowCount) throw new Error('In use: ' + r.name);
    }
    for (const r of refs.filter((r) => r.action === 'CASCADE')) {
      await client.query(`DELETE FROM ${r.child} WHERE ${r.keys[0]}=$1`, [id]);
    }
    const deleted = await client.query(`DELETE FROM ${parent} WHERE id=$1`, [
      id,
    ]);
    if (deleted.rowCount !== 1) throw new Error('Delete failed');
    for (const r of refs) {
      const left = await client.query(
        `SELECT 1 FROM ${r.child} WHERE ${r.keys[0]}=$1 LIMIT 1`,
        [id],
      );
      if (left.rowCount) throw new Error('Residual reference: ' + r.name);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// The production runner opens a single administrator session before migrating.
export async function verifyCutover(
  client: Pick<import('pg').Client, 'query'>,
) {
  const ready = await client.query(`SELECT
    current_setting('cosmetic.logical_references',true) = '0016-ready'
    AND NOT EXISTS (SELECT FROM pg_stat_activity
      WHERE datname=current_database() AND usename='cosmetic_svc') AS ready`);
  if (!ready.rows[0].ready)
    throw new Error('Drain both APIs and acknowledge 0016 first');
  const audit = await client.query(cutoverAuditSql);
  if (audit.rows.some((row) => row.violations !== 0))
    throw new Error('Reference audit failed');
}
