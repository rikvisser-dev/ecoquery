import { defineConfig } from 'drizzle-kit'

// Only used to generate SQL migrations. Wrangler applies them to D1:
//   npm run db:migrate:local | npm run db:migrate:remote
export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'sqlite',
})
