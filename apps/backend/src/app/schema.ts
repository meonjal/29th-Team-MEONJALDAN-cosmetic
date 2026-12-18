import { sql } from 'drizzle-orm';
import {
  pgTable,
  check,
  primaryKey,
  foreignKey,
  index,
  uniqueIndex,
  unique,
  text,
  uuid,
  integer,
  bigint,
  timestamp,
  boolean,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey(),
    name: text(),
    nickname: text(),
    phoneNumber: text('phone_number'),
    email: text(),
    profileImageUrl: text('profile_image_url'),
    additionalProfileImageUrls: text('additional_profile_image_urls')
      .array()
      .notNull()
      .default([]),
    profileImageObjectKeys: text('profile_image_object_keys')
      .array()
      .notNull()
      .default([]),
  },
  (t) => [
    uniqueIndex('users_nickname_lower_unique').on(
      sql`lower(${t.nickname} COLLATE "C")`,
    ),
    check(
      'users_nickname_check',
      sql`${t.nickname} ~ '^[가-힣A-Za-z0-9]{2,12}$'`,
    ),
    check(
      'users_profile_images_check',
      sql`cardinality(${t.additionalProfileImageUrls}) = 0 OR (
  ${t.profileImageUrl} IS NOT NULL AND array_ndims(${t.additionalProfileImageUrls}) = 1
  AND array_lower(${t.additionalProfileImageUrls}, 1) = 1 AND cardinality(${t.additionalProfileImageUrls}) <= 4
  AND array_position(${t.additionalProfileImageUrls}, NULL) IS NULL)`,
    ),
    check(
      'users_profile_photo_count',
      sql`cardinality(${t.profileImageObjectKeys}) + cardinality(${t.additionalProfileImageUrls})
 + (${t.profileImageUrl} IS NOT NULL)::integer <= 5 AND array_position(${t.profileImageObjectKeys}, NULL) IS NULL`,
    ),
  ],
);
function masterTable<T extends 'brands' | 'interests'>(name: T) {
  return pgTable(
    name,
    {
      id: uuid().primaryKey(),
      name: text().notNull().unique(`${name}_name_unique`),
      sortOrder: integer('sort_order').notNull(),
    },
    (t) => [
      check(`${name}_name_check`, sql`length(${t.name}) <= 40`),
      check(
        `${name}_name_check1`,
        sql`${t.name} = btrim(${t.name}) AND length(${t.name}) > 0`,
      ),
      check(`${name}_sort_order_check`, sql`${t.sortOrder} >= 0`),
    ],
  );
}
export const brands = masterTable('brands');
export const interests = masterTable('interests');
export const userInterests = pgTable(
  'user_interests',
  {
    userId: uuid('user_id').notNull(),
    interestId: uuid('interest_id').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'user_interests_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    primaryKey({
      name: 'user_interests_pkey',
      columns: [t.userId, t.interestId],
    }),
    foreignKey({
      name: 'user_interests_interest_fk',
      columns: [t.interestId],
      foreignColumns: [interests.id],
    }).onDelete('restrict'),
    index('user_interests_interest_id').on(t.interestId),
  ],
);
export const userPreferredBrands = pgTable(
  'user_preferred_brands',
  {
    userId: uuid('user_id').notNull(),
    brandId: uuid('brand_id').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'user_preferred_brands_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    primaryKey({
      name: 'user_preferred_brands_pkey',
      columns: [t.userId, t.brandId],
    }),
    foreignKey({
      name: 'user_preferred_brands_brand_fk',
      columns: [t.brandId],
      foreignColumns: [brands.id],
    }).onDelete('restrict'),
    index('user_preferred_brands_brand_id').on(t.brandId),
  ],
);
export const nonces = pgTable(
  'social_login_nonces',
  {
    hash: text().primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('social_login_nonces_hash_check', sql`length(${t.hash}) = 64`),
    index('social_login_nonces_expiry').on(t.expiresAt),
  ],
);
export const socialAccounts = pgTable(
  'social_accounts',
  {
    provider: text().notNull(),
    subject: text().notNull(),
    userId: uuid('user_id').notNull().unique('social_accounts_user_id_key'),
  },
  (t) => [
    foreignKey({
      name: 'social_accounts_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    primaryKey({
      name: 'social_accounts_pkey',
      columns: [t.provider, t.subject],
    }),
    check(
      'social_accounts_provider_check',
      sql`${t.provider} IN ('kakao','apple')`,
    ),
    check('social_accounts_subject_check', sql`length(${t.subject}) > 0`),
  ],
);
export const userConsents = pgTable(
  'user_consents',
  {
    userId: uuid('user_id').primaryKey(),
    policyVersion: text('policy_version').notNull(),
    termsAccepted: boolean('terms_accepted').notNull(),
    privacyAccepted: boolean('privacy_accepted').notNull(),
    marketingOptIn: boolean('marketing_opt_in').notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true })
      .default(sql`statement_timestamp()`)
      .notNull(),
  },
  (t) => [
    foreignKey({
      name: 'user_consents_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    check(
      'user_consents_policy_version_check',
      sql`length(${t.policyVersion}) > 0`,
    ),
    check('user_consents_terms_accepted_check', sql`${t.termsAccepted}`),
    check('user_consents_privacy_accepted_check', sql`${t.privacyAccepted}`),
  ],
);
export const sessions = pgTable(
  'user_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    foreignKey({
      name: 'user_sessions_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    check('user_sessions_token_hash_check', sql`length(${t.tokenHash}) = 64`),
    index('user_sessions_expiry').on(t.expiresAt),
  ],
);
export const storageObjectDeletions = pgTable(
  'storage_object_deletions',
  {
    key: text('object_key').primaryKey(),
    userId: uuid('user_id').notNull(),
    retiredAt: timestamp('retired_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    nextAttemptAt: timestamp('next_attempt_at', {
      withTimezone: true,
    }).defaultNow(),
  },
  (t) => [
    index('storage_object_deletions_due')
      .on(t.nextAttemptAt)
      .where(sql`${t.nextAttemptAt} IS NOT NULL`),
  ],
);

const auditColumns = () => ({
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const productCategories = pgTable(
  'product_categories',
  {
    id: uuid().primaryKey(),
    parentId: uuid('parent_id'),
    productType: text('product_type', {
      enum: ['COSMETIC', 'DEVICE'],
    }).notNull(),
    name: text().notNull(),
    sortOrder: integer('sort_order').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns(),
  },
  (t) => [
    foreignKey({
      name: 'product_categories_parent_type_fk',
      columns: [t.parentId, t.productType],
      foreignColumns: [t.id, t.productType],
    }),
    unique('product_categories_id_type').on(t.id, t.productType),
    check(
      'product_categories_type_check',
      sql`${t.productType} in ('COSMETIC','DEVICE')`,
    ),
    unique('product_categories_sibling_name')
      .on(t.parentId, t.name)
      .nullsNotDistinct(),
    check('product_categories_parent_check', sql`${t.parentId} <> ${t.id}`),
    check(
      'product_categories_name_check',
      sql`length(btrim(${t.name})) between 1 and 100`,
    ),
    check('product_categories_order_check', sql`${t.sortOrder} >= 0`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid().primaryKey(),
    brandId: uuid('brand_id').notNull(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => productCategories.id),
    name: text().notNull(),
    description: text(),
    status: text().notNull().default('ACTIVE'),
    ...auditColumns(),
  },
  (t) => [
    foreignKey({
      name: 'products_brand_fk',
      columns: [t.brandId],
      foreignColumns: [brands.id],
    }),
    unique('products_brand_name').on(t.brandId, t.name),
    index('products_category_idx').on(t.categoryId),
    check(
      'products_name_check',
      sql`length(btrim(${t.name})) between 1 and 200`,
    ),
    check(
      'products_status_check',
      sql`${t.status} in ('ACTIVE','INACTIVE','DISCONTINUED','DRAFT')`,
    ),
  ],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    name: text().notNull(),
    price: integer(),
    isDefault: boolean('is_default').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull(),
    ...auditColumns(),
  },
  (t) => [
    unique('product_variants_name').on(t.productId, t.name),
    uniqueIndex('product_variants_one_default')
      .on(t.productId)
      .where(sql`${t.isDefault}`),
    check('product_variants_price_check', sql`${t.price} >= 0`),
    check(
      'product_variants_name_check',
      sql`length(btrim(${t.name})) between 1 and 100`,
    ),
    check('product_variants_order_check', sql`${t.sortOrder} >= 0`),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: uuid().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    objectKey: text('object_key').notNull(),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    unique('product_images_key').on(t.productId, t.objectKey),
    unique('product_images_order').on(t.productId, t.sortOrder),
    check('product_images_order_check', sql`${t.sortOrder} >= 0`),
  ],
);

export const admins = pgTable(
  'admins',
  {
    id: uuid().primaryKey(),
    loginId: text('login_id').notNull().unique(),
    name: text().notNull(),
    passwordHash: text('password_hash').notNull(),
    status: text().notNull().default('ACTIVE'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    mustChangePassword: boolean('must_change_password').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check('admins_login_id_check', sql`${t.loginId} ~ '^[a-z0-9._-]{1,50}$'`),
    check('admins_name_check', sql`length(trim(${t.name})) between 1 and 50`),
    check(
      'admins_state_check',
      sql`(${t.status} = 'ACTIVE' AND ${t.failedLoginCount} BETWEEN 0 AND 4) OR (${t.status} = 'LOCKED' AND ${t.failedLoginCount} = 5) OR (${t.status} = 'DISABLED' AND ${t.failedLoginCount} = 0)`,
    ),
  ],
);
export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: uuid().primaryKey(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => admins.id),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    index('admin_sessions_admin_idx').on(t.adminId),
    index('admin_sessions_expiry_idx').on(t.expiresAt),
  ],
);
export const adminLoginHistories = pgTable(
  'admin_login_histories',
  {
    id: uuid().primaryKey(),
    adminId: uuid('admin_id').references(() => admins.id),
    actorId: uuid('actor_id').references(() => admins.id),
    result: text().notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('admin_history_admin_idx').on(t.adminId, t.createdAt),
    index('admin_history_created_idx').on(t.createdAt),
  ],
);

export const mediaUploads = pgTable(
  'media_uploads',
  {
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    mediaType: text('media_type', { enum: ['IMAGE', 'VIDEO'] }).notNull(),
    contentType: text('content_type').notNull(),
    fileSize: bigint('file_size', { mode: 'number' }).notNull(),
    tempKey: text('temp_key').notNull().unique(),
    stagedKeys: text('staged_keys').array().notNull().default([]),
    objectKey: text('object_key').unique(),
    thumbnailObjectKey: text('thumbnail_object_key'),
    width: integer(),
    height: integer(),
    durationMs: integer('duration_ms'),
    status: text({
      enum: ['PENDING', 'READY', 'ATTACHED', 'FAILED', 'EXPIRED'],
    })
      .notNull()
      .default('PENDING'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    cleanedAt: timestamp('cleaned_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (t) => [
    index('media_upload_owner_idx').on(t.userId, t.createdAt),
    index('media_upload_expiry_idx')
      .on(t.expiresAt)
      .where(sql`${t.cleanedAt} is null`),
    check(
      'media_upload_status_check',
      sql`${t.status} in ('PENDING','READY','ATTACHED','FAILED','EXPIRED')`,
    ),
    check(
      'media_upload_format_check',
      sql`(${t.mediaType} = 'IMAGE' and ${t.contentType} in ('image/png','image/jpeg','image/webp') and ${t.fileSize} between 1 and 10485760) or (${t.mediaType} = 'VIDEO' and ${t.contentType} in ('video/mp4','video/quicktime') and ${t.fileSize} between 1 and 52428800)`,
    ),
    check(
      'media_upload_ready_check',
      sql`${t.status} not in ('READY','ATTACHED') or
 (${t.objectKey} is not null and ${t.objectKey} <> ${t.tempKey} and ${t.width} is not null and ${t.width} > 0 and ${t.height} is not null and ${t.height} > 0 and
 ((${t.mediaType} = 'IMAGE' and ${t.durationMs} is null and ${t.thumbnailObjectKey} is null) or
 (${t.mediaType} = 'VIDEO' and ${t.durationMs} is not null and ${t.durationMs} between 1 and 10000 and ${t.thumbnailObjectKey} is not null)))`,
    ),
  ],
);

export const posts = pgTable(
  'posts',
  {
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    content: text(),
    ...auditColumns(),
  },
  (t) => [
    check(
      'posts_content_check',
      sql`length(btrim(${t.content})) between 1 and 500`,
    ),
    index('posts_author_idx').on(t.userId, t.createdAt.desc(), t.id.desc()),
    index('posts_recent_idx').on(t.createdAt.desc(), t.id.desc()),
  ],
);
export const postTopics = pgTable(
  'post_topics',
  {
    postId: uuid('post_id').notNull(),
    interestId: uuid('interest_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'post_topics_pkey', columns: [t.postId, t.interestId] }),
    foreignKey({
      name: 'post_topics_post_fk',
      columns: [t.postId],
      foreignColumns: [posts.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'post_topics_interest_fk',
      columns: [t.interestId],
      foreignColumns: [interests.id],
    }),
    index('post_topics_interest_idx').on(t.interestId),
  ],
);

export const postComments = pgTable(
  'post_comments',
  {
    id: uuid().primaryKey(),
    postId: uuid('post_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    content: text().notNull(),
    ...auditColumns(),
  },
  (t) => [
    foreignKey({
      name: 'post_comments_post_fk',
      columns: [t.postId],
      foreignColumns: [posts.id],
    }),
    check(
      'post_comments_content_check',
      sql`char_length(${t.content}) between 1 and 200 and ${t.content} ~ '[^[:space:]]'`,
    ),
    index('post_comments_post_idx').on(
      t.postId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
  ],
);
export const userFollows = pgTable(
  'user_follows',
  {
    followerId: uuid('follower_id').notNull(),
    followeeId: uuid('followee_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({
      name: 'user_follows_pk',
      columns: [t.followerId, t.followeeId],
    }),
    check('user_follows_not_self', sql`${t.followerId} <> ${t.followeeId}`),
    foreignKey({
      name: 'user_follows_follower_fk',
      columns: [t.followerId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'user_follows_followee_fk',
      columns: [t.followeeId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    index('user_follows_followee_idx').on(t.followeeId, t.followerId),
  ],
);

export const postBookmarks = pgTable(
  'post_bookmarks',
  {
    userId: uuid('user_id').notNull(),
    postId: uuid('post_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'post_bookmarks_pk', columns: [t.userId, t.postId] }),
    foreignKey({
      name: 'post_bookmarks_user_fk',
      columns: [t.userId],
      foreignColumns: [users.id],
    }),
    foreignKey({
      name: 'post_bookmarks_post_fk',
      columns: [t.postId],
      foreignColumns: [posts.id],
    }),
  ],
);
export const postLikes = pgTable(
  'post_likes',
  {
    postId: uuid('post_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId] }),
    foreignKey({
      name: 'post_likes_post_fk',
      columns: [t.postId],
      foreignColumns: [posts.id],
    }),
  ],
);
const postChild = () => ({
  id: uuid().primaryKey(),
  postId: uuid('post_id')
    .notNull()
    .references(() => posts.id),
  sortOrder: bigint('sort_order', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const postMedia = pgTable(
  'post_media',
  {
    ...postChild(),
    mediaUploadId: uuid('media_upload_id')
      .notNull()
      .unique()
      .references(() => mediaUploads.id),
  },
  (t) => [
    unique('post_media_position').on(t.postId, t.sortOrder),
    check('post_media_order_check', sql`${t.sortOrder} between 0 and 4`),
  ],
);
export const postProductTags = pgTable(
  'post_product_tags',
  {
    ...postChild(),
    productVariantId: uuid('product_variant_id').references(
      () => productVariants.id,
      { onDelete: 'restrict' },
    ),
    brandName: text('brand_name').notNull(),
    productName: text('product_name').notNull(),
    variantName: text('variant_name'),
  },
  (t) => [
    unique('post_tags_position').on(t.postId, t.sortOrder),
    unique('post_tags_variant').on(t.postId, t.productVariantId),
    index('post_tags_variant_idx').on(t.productVariantId, t.postId),
    check('post_tags_order_check', sql`${t.sortOrder} >= 0`),
    check(
      'post_tags_names_check',
      sql`length(btrim(${t.brandName})) between 1 and 40 and length(btrim(${t.productName})) between 1 and 200 and (${t.variantName} is null or length(btrim(${t.variantName})) between 1 and 100)`,
    ),
  ],
);

export const notificationSettings = pgTable(
  'notification_settings',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    inAppEnabled: boolean('in_app_enabled').notNull().default(true),
    postLikeEnabled: boolean('post_like_enabled').notNull().default(true),
    postCommentEnabled: boolean('post_comment_enabled').notNull().default(true),
    newFollowerEnabled: boolean('new_follower_enabled').notNull().default(true),
    followedUserPostEnabled: boolean('followed_user_post_enabled')
      .notNull()
      .default(true),
    version: bigint({ mode: 'number' }).notNull().default(1),
    ...auditColumns(),
  },
  (t) => [check('notification_settings_version', sql`${t.version} >= 1`)],
);

export const inAppNotifications = pgTable(
  'in_app_notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text({
      enum: [
        'POST_LIKED',
        'POST_COMMENTED',
        'NEW_FOLLOWER',
        'FOLLOWED_USER_POST_PUBLISHED',
      ],
    }).notNull(),
    postId: uuid('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    commentId: uuid('comment_id').references(() => postComments.id, {
      onDelete: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true, precision: 3 }),
  },
  (t) => [
    check(
      'in_app_notifications_other_user',
      sql`${t.actorUserId} <> ${t.recipientUserId}`,
    ),
    check(
      'in_app_notifications_target',
      sql`
    (${t.type}='NEW_FOLLOWER' AND ${t.postId} IS NULL AND ${t.commentId} IS NULL)
    OR (${t.type} IN ('POST_LIKED','FOLLOWED_USER_POST_PUBLISHED') AND ${t.postId} IS NOT NULL AND ${t.commentId} IS NULL)
    OR (${t.type}='POST_COMMENTED' AND ${t.postId} IS NOT NULL AND ${t.commentId} IS NOT NULL)`,
    ),
    uniqueIndex('in_app_notifications_like')
      .on(t.recipientUserId, t.actorUserId, t.postId)
      .where(sql`${t.type}='POST_LIKED'`),
    uniqueIndex('in_app_notifications_follow')
      .on(t.recipientUserId, t.actorUserId)
      .where(sql`${t.type}='NEW_FOLLOWER'`),
    uniqueIndex('in_app_notifications_comment')
      .on(t.recipientUserId, t.commentId)
      .where(sql`${t.type}='POST_COMMENTED'`),
    uniqueIndex('in_app_notifications_post')
      .on(t.recipientUserId, t.postId)
      .where(sql`${t.type}='FOLLOWED_USER_POST_PUBLISHED'`),
    index('in_app_notifications_inbox').on(
      t.recipientUserId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    index('in_app_notifications_expiry').on(t.createdAt),
    index('in_app_notifications_post_id').on(t.postId),
  ],
);
