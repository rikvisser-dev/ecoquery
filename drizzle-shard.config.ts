import { defineConfig } from "drizzle-kit";

// Migrations for the usage-shard databases (USAGE_SHARD_n in
// cloudflare.config.ts). The primary database uses drizzle.config.ts.
export default defineConfig({
	out: "./drizzle-shard",
	schema: "./src/db/shard-schema.ts",
	dialect: "sqlite",
});
