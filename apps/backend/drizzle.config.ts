import { defineConfig } from 'drizzle-kit';

const url = process.env.MIGRATION_DATABASE_URL;

export default defineConfig({
  dialect: 'postgresql',
  schema: './apps/backend/src/app/schema.ts',
  out: './apps/backend/db/migrations',
  ...(url && { dbCredentials: { url } }),
});
