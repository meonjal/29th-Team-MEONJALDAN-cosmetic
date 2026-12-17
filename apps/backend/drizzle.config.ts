import { defineConfig } from 'drizzle-kit';

const url = process.env.MIGRATION_DATABASE_URL;

export default defineConfig({
  dialect: 'postgresql',
  schema: './backend/src/app/schema.ts',
  out: './backend/db/migrations',
  ...(url && { dbCredentials: { url } }),
});
