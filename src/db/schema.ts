import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { defineUsageTables } from "./usage-tables.ts";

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
	/** Database that holds this user's usage data (src/db/shard-routing.ts) */
	shard: integer("shard").notNull().default(0),
	/**
	 * Keeps this person's analytics anonymous: PostHog never learns who they
	 * are (src/lib/analytics.ts). Switched in Settings → Privacy.
	 */
	analyticsAnonymous: integer("analytics_anonymous", { mode: "boolean" })
		.notNull()
		.default(false),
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
// App tables (also in each shard database: ./shard-schema.ts)
// ---------------------------------------------------------------------------

export const { chatImport, usageEntry, userSettings } = defineUsageTables(
	() => user.id
);

/**
 * Tokens that let an agent, the CLI or an MCP client log usage without a
 * browser session. Kept in the primary database with the other auth tables;
 * the usage they log goes to the owner's shard. Only a SHA-256 hash is
 * stored; the token itself is shown once, when it is made.
 */
export const apiToken = sqliteTable(
	"api_token",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** What the user called it, e.g. "Claude Code on my laptop" */
		name: text("name").notNull(),
		/** Hex SHA-256 of the whole token */
		tokenHash: text("token_hash").notNull().unique(),
		/** The first characters of the token, so the user can tell tokens apart */
		prefix: text("prefix").notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
		/** Updated at most once an hour, to save writes */
		lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
	},
	(t) => [index("api_token_user_idx").on(t.userId)]
);
