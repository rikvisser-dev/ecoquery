import { sql } from "drizzle-orm";
import {
	index,
	integer,
	real,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

// ---------------------------------------------------------------------------
// Better Auth tables (shape required by the drizzle adapter)
// ---------------------------------------------------------------------------

const timestamps = {
	createdAt: integer("created_at", { mode: "timestamp_ms" })
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
	updatedAt: integer("updated_at", { mode: "timestamp_ms" })
		.notNull()
		.default(sql`(unixepoch() * 1000)`)
		.$onUpdate(() => new Date()),
};

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("email_verified", { mode: "boolean" })
		.notNull()
		.default(false),
	image: text("image"),
	...timestamps,
});

export const session = sqliteTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
		token: text("token").notNull().unique(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		...timestamps,
	},
	(t) => [index("session_user_id_idx").on(t.userId)]
);

export const account = sqliteTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: integer("access_token_expires_at", {
			mode: "timestamp_ms",
		}),
		refreshTokenExpiresAt: integer("refresh_token_expires_at", {
			mode: "timestamp_ms",
		}),
		scope: text("scope"),
		password: text("password"),
		...timestamps,
	},
	(t) => [index("account_user_id_idx").on(t.userId)]
);

export const verification = sqliteTable(
	"verification",
	{
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
		...timestamps,
	},
	// Better Auth looks tokens up by identifier (password resets).
	(t) => [index("verification_identifier_idx").on(t.identifier)]
);

/** Counters for Better Auth's rate limiter: one row per IP address and endpoint. */
export const rateLimit = sqliteTable("rate_limit", {
	id: text("id").primaryKey(),
	key: text("key").notNull().unique(),
	count: integer("count").notNull(),
	/** Time of the last counted request, in milliseconds */
	lastRequest: integer("last_request").notNull(),
});

// ---------------------------------------------------------------------------
// App tables
// ---------------------------------------------------------------------------

/** One file import (ChatGPT / Claude data export). Only aggregates are stored. */
export const chatImport = sqliteTable(
	"chat_import",
	{
		/** UUID generated in app code, so an import can be written in one D1 batch */
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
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
 * A day's worth of AI usage for one user. Either entered by hand (source =
 * 'manual') or derived from a chat export (source = 'import').
 */
export const usageEntry = sqliteTable(
	"usage_entry",
	{
		id: integer("id").primaryKey({ autoIncrement: true }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** ISO date, YYYY-MM-DD. Imports are stored per month, on the 1st. */
		date: text("date").notNull(),
		source: text("source", { enum: ["manual", "import"] }).notNull(),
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
export const userSettings = sqliteTable("user_settings", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** Key into GRIDS in src/lib/impact.ts */
	grid: text("grid").notNull().default("world"),
	/** Optional monthly energy budget, in Wh */
	monthlyBudgetWh: real("monthly_budget_wh"),
	updatedAt: integer("updated_at", { mode: "timestamp_ms" })
		.notNull()
		.default(sql`(unixepoch() * 1000)`)
		.$onUpdate(() => new Date()),
});
