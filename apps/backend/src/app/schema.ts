import { sql } from 'drizzle-orm';
import {
  pgTable,
  check,
  primaryKey,
  foreignKey,
  index,
  text,
  uuid,
  integer,
  timestamp,
  boolean,
} from 'drizzle-orm/pg-core';

export const samples = pgTable(
  'samples',
  {
    id: uuid().primaryKey(),
    name: text().notNull(),
  },
  (t) => [
    check('samples_name_check', sql`length(${t.name}) <= 100`),
    check('samples_name_check1', sql`length(trim(${t.name})) > 0`),
  ],
);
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
export const signupConsents = pgTable(
  'signup_consents',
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
      name: 'signup_consents_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    check(
      'signup_consents_policy_version_check',
      sql`length(${t.policyVersion}) > 0`,
    ),
    check('signup_consents_terms_accepted_check', sql`${t.termsAccepted}`),
    check('signup_consents_privacy_accepted_check', sql`${t.privacyAccepted}`),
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
export const retiredPhotos = pgTable(
  'retired_profile_photos',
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
    index('retired_profile_photos_due')
      .on(t.nextAttemptAt)
      .where(sql`${t.nextAttemptAt} IS NOT NULL`),
  ],
);
