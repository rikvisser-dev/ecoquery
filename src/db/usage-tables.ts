import { sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import {
	index,
	integer,
	real,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

/**
 * The tables that hold a user's usage data. They live in the primary database
 * for users on shard 0 and in a shard database for everyone else (see
 * ./shards.ts). Shards have no user table, so there the user id is a plain
 * column; in the primary it cascades from the user row as before.
 */
export const defineUsageTables = (userId?: () => AnySQLiteColumn) => {
	const userIdColumn = () => {
		const column = text("user_id").notNull();
		return userId ? column.references(userId, { onDelete: "cascade" }) : column;
	};
	const settingsUserIdColumn = () => {
		const column = text("user_id").primaryKey();
		return userId ? column.references(userId, { onDelete: "cascade" }) : column;
	};

	/** One file import (ChatGPT / Claude data export). Only aggregates are stored. */
	const chatImport = sqliteTable(
		"chat_import",
		{
			/** UUID generated in app code, so an import can be written in one D1 batch */
			id: text("id").primaryKey(),
			userId: userIdColumn(),
			provider: text("provider", { enum: ["chatgpt", "claude"] }).notNull(),
			fileName: text("file_name").notNull(),
			conversations: integer("conversations").notNull(),
			responses: integer("responses").notNull(),
			firstDate: text("first_date"),
			lastDate: text("last_date"),
			createdAt: integer("created_at", { mode: "timestamp_ms" })
				.notNull()
				.default(sql`(unixepoch() * 1000)`),
		},
		(t) => [index("chat_import_user_idx").on(t.userId)]
	);

	/**
	 * A day's worth of AI usage for one user. Entered by hand (source =
	 * 'manual'), derived from a chat export (source = 'import'), or sent by an
	 * agent with an API token (source = 'agent'). Agent rows are tallies: one
	 * per day, tool, kind and model, added to on every call.
	 */
	const usageEntry = sqliteTable(
		"usage_entry",
		{
			id: integer("id").primaryKey({ autoIncrement: true }),
			userId: userIdColumn(),
			/** ISO date, YYYY-MM-DD. Imports are stored per month, on the 1st. */
			date: text("date").notNull(),
			source: text("source", { enum: ["manual", "import", "agent"] }).notNull(),
			importId: text("import_id").references(() => chatImport.id, {
				onDelete: "cascade",
			}),
			tool: text("tool").notNull(),
			/** Key into INTERACTION_TYPES in src/lib/impact.ts */
			kind: text("kind").notNull(),
			/** Model id (src/lib/models.ts), when known. Null for older rows. */
			model: text("model"),
			count: integer("count").notNull(),
			/** Snapshot of the estimate at write time so methodology changes are explicit */
			energyWh: real("energy_wh").notNull(),
			note: text("note"),
			createdAt: integer("created_at", { mode: "timestamp_ms" })
				.notNull()
				.default(sql`(unixepoch() * 1000)`),
		},
		(t) => [
			index("usage_entry_user_date_idx").on(t.userId, t.date),
			// Without it, deleting or replacing an import (and the ON DELETE CASCADE
			// from chat_import) scans every user's usage rows.
			index("usage_entry_import_idx").on(t.importId),
		]
	);

	/** Per-user preferences. A missing row means defaults. */
	const userSettings = sqliteTable("user_settings", {
		userId: settingsUserIdColumn(),
		/** Key into GRIDS in src/lib/impact.ts */
		grid: text("grid").notNull().default("world"),
		/** Optional monthly energy budget, in Wh */
		monthlyBudgetWh: real("monthly_budget_wh"),
		/**
		 * What the user mainly uses AI for: a key into ROLES in src/lib/role.ts.
		 * Null until they say, and then it is worked out from their usage.
		 */
		role: text("role"),
		updatedAt: integer("updated_at", { mode: "timestamp_ms" })
			.notNull()
			.default(sql`(unixepoch() * 1000)`)
			.$onUpdate(() => new Date()),
	});

	return { chatImport, usageEntry, userSettings };
};
