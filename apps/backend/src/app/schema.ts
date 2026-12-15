import {
  pgTable,
  text,
  uuid,
  integer,
  timestamp,
  boolean,
} from 'drizzle-orm/pg-core';

export const samples = pgTable('samples', {
  id: uuid().primaryKey(),
  name: text().notNull(),
});
export const users = pgTable('users', {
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
});
const masterColumns = () => ({
  id: uuid().primaryKey(),
  name: text().notNull(),
  sortOrder: integer('sort_order').notNull(),
});
export const brands = pgTable('brands', masterColumns());
export const interests = pgTable('interests', masterColumns());
export const userInterests = pgTable('user_interests', {
  userId: uuid('user_id').notNull(),
  interestId: uuid('interest_id').notNull(),
});
export const userPreferredBrands = pgTable('user_preferred_brands', {
  userId: uuid('user_id').notNull(),
  brandId: uuid('brand_id').notNull(),
});
export const nonces = pgTable('social_login_nonces', {
  hash: text().primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
export const socialAccounts = pgTable('social_accounts', {
  provider: text().notNull(),
  subject: text().notNull(),
  userId: uuid('user_id').notNull(),
});
export const signupConsents = pgTable('signup_consents', {
  userId: uuid('user_id').primaryKey(),
  policyVersion: text('policy_version').notNull(),
  termsAccepted: boolean('terms_accepted').notNull(),
  privacyAccepted: boolean('privacy_accepted').notNull(),
  marketingOptIn: boolean('marketing_opt_in').notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});
export const sessions = pgTable('user_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
export const retiredPhotos = pgTable('retired_profile_photos', {
  key: text('object_key').primaryKey(),
  userId: uuid('user_id').notNull(),
  retiredAt: timestamp('retired_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  nextAttemptAt: timestamp('next_attempt_at', {
    withTimezone: true,
  }).defaultNow(),
});
