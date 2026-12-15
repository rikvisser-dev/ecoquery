import { defineUsageTables } from "./usage-tables.ts";

/**
 * Schema of a shard database: only the usage tables, without the user table
 * or foreign keys to it. Migrations are in drizzle-shard/.
 */
export const { chatImport, usageEntry, userSettings } = defineUsageTables();
