/**
 * Logging for agents, the CLI and MCP clients, which sign in with an API
 * token instead of a browser session. Used by /api/v1/* and /mcp.
 */
import { env, waitUntil } from "cloudflare:workers";
import {
	and,
	desc,
	eq,
	gte,
	isNull,
	lt,
	notExists,
	or,
	sql,
} from "drizzle-orm";

import { drizzle } from "drizzle-orm/d1";

import { db } from "#/db";
import * as schema from "#/db/schema";
import { apiToken, usageEntry, user, userSettings } from "#/db/schema";
import { toShard } from "#/db/shard-routing";
import { usageDb } from "#/db/shards";
import type { AgentEntry, Footprint } from "#/lib/agent-log";
import { footprintStart, toAgentEntry } from "#/lib/agent-log";
import { bearerToken, hashToken } from "#/lib/api-token";
import type { GridKey } from "#/lib/impact";
import { DEFAULT_GRID, GRIDS } from "#/lib/impact";
import { reportServerError } from "./error-reporting";
import { RATE_LIMITED_MESSAGE } from "./rate-limit";
import { energyWh } from "./usage";

/** last_used_at is rewritten at most this often, to save D1 writes */
const LAST_USED_RESOLUTION_MS = 3_600_000;

/**
 * The primary database without a read-replica session. Only asked when a
 * replica doesn't know a token, which happens for a few seconds after the
 * token is made: exactly when someone runs `ecoquery login`.
 */
const primary = drizzle(env.DB, { schema });

/** Whose usage a request is about, and which database holds it. */
export interface AgentUser {
	shard: number;
	userId: string;
}

/** A failure with the HTTP status it should be answered with. */
export class ApiError extends Error {
	readonly status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

const findToken = (client: typeof db, tokenHash: string) =>
	client
		.select({
			id: apiToken.id,
			userId: apiToken.userId,
			lastUsedAt: apiToken.lastUsedAt,
			shard: user.shard,
		})
		.from(apiToken)
		.innerJoin(user, eq(user.id, apiToken.userId))
		.where(eq(apiToken.tokenHash, tokenHash));

/** The user an API token belongs to. Throws a 401 ApiError if there is none. */
export const authenticate = async (request: Request): Promise<AgentUser> => {
	const token = bearerToken(request.headers.get("authorization"));
	if (!token) {
		throw new ApiError(
			401,
			"Send an EcoQuery API token as 'Authorization: Bearer eq_…'. Make one under Settings → Agents."
		);
	}
	const tokenHash = await hashToken(token);
	let rows = await findToken(db, tokenHash);
	if (rows.length === 0) {
		rows = await findToken(primary, tokenHash);
	}
	const [row] = rows;
	if (!row) {
		throw new ApiError(401, "This API token is not valid or was revoked.");
	}
	const now = Date.now();
	const stale = now - LAST_USED_RESOLUTION_MS;
	if (!row.lastUsedAt || row.lastUsedAt.getTime() < stale) {
		waitUntil(
			db
				.update(apiToken)
				.set({ lastUsedAt: new Date(now) })
				.where(eq(apiToken.id, row.id))
				.then(() => undefined)
		);
	}
	return { userId: row.userId, shard: toShard(row.shard) };
};

const limitWrite = async (userId: string): Promise<void> => {
	const { success } = await env.WRITE_LIMITER.limit({ key: userId });
	if (!success) {
		throw new ApiError(429, RATE_LIMITED_MESSAGE);
	}
};

/** The carbon intensity the user has chosen, in g CO₂ per kWh. */
export const userGridIntensity = async ({
	userId,
	shard,
}: AgentUser): Promise<number> => {
	const [row] = await usageDb(shard)
		.select({ grid: userSettings.grid })
		.from(userSettings)
		.where(eq(userSettings.userId, userId));
	const grid = (row?.grid ?? DEFAULT_GRID) as GridKey;
	return (GRIDS[grid] ?? GRIDS[DEFAULT_GRID]).gPerKwh;
};

/**
 * Stores an agent's report. Reports without a note are added to the day's
 * tally for the same tool, kind and model, so a busy agent makes one row a
 * day rather than hundreds. The update and the insert-if-missing run in one
 * atomic batch, so two reports at once cannot both insert.
 */
export const logAgentUsage = async (
	{ userId, shard }: AgentUser,
	raw: unknown
): Promise<AgentEntry> => {
	const entry = toAgentEntry(raw, new Date());
	await limitWrite(userId);
	const shardDb = usageDb(shard);

	const values = {
		userId,
		source: "agent" as const,
		date: entry.date,
		tool: entry.tool,
		kind: entry.kind,
		model: entry.model,
		count: entry.count,
		energyWh: entry.energyWh,
		note: entry.note,
	};
	if (entry.note) {
		await shardDb.insert(usageEntry).values(values);
		return entry;
	}

	const sameTally = and(
		eq(usageEntry.userId, userId),
		eq(usageEntry.source, "agent"),
		eq(usageEntry.date, entry.date),
		eq(usageEntry.tool, entry.tool),
		eq(usageEntry.kind, entry.kind),
		entry.model ? eq(usageEntry.model, entry.model) : isNull(usageEntry.model),
		isNull(usageEntry.note)
	);
	await shardDb.batch([
		shardDb
			.update(usageEntry)
			.set({
				count: sql`${usageEntry.count} + ${entry.count}`,
				energyWh: sql`${usageEntry.energyWh} + ${entry.energyWh}`,
			})
			.where(sameTally),
		// Insert the tally if the update found none. Drizzle checks that the
		// selected keys match the table's columns, in the table's order.
		shardDb.insert(usageEntry).select((qb) =>
			qb
				.select({
					id: sql<number>`null`.as("id"),
					userId: sql<string>`${userId}`.as("user_id"),
					date: sql<string>`${entry.date}`.as("date"),
					source: sql<"agent">`'agent'`.as("source"),
					importId: sql<null>`null`.as("import_id"),
					tool: sql<string>`${entry.tool}`.as("tool"),
					kind: sql<string>`${entry.kind}`.as("kind"),
					model: sql<string | null>`${entry.model}`.as("model"),
					count: sql<number>`${entry.count}`.as("count"),
					energyWh: sql<number>`${entry.energyWh}`.as("energy_wh"),
					note: sql<null>`null`.as("note"),
					createdAt: sql<Date>`(unixepoch() * 1000)`.as("created_at"),
				})
				.from(sql`(select 1)`)
				.where(
					notExists(
						qb.select({ one: sql`1` }).from(usageEntry).where(sameTally)
					)
				)
		),
	]);
	return entry;
};

const MAX_TOOLS_LISTED = 8;

/** Everything logged from `days` days ago up to today, from every source. */
export const getFootprint = async (
	agentUser: AgentUser,
	days: number
): Promise<Footprint> => {
	const { userId, shard } = agentUser;
	const now = new Date();
	const from = footprintStart(days, now);
	// Imports are stored on the 1st of each month, so they count from the
	// month `from` falls in. Matching the date prefix keeps that simple.
	const inRange = and(
		eq(usageEntry.userId, userId),
		or(
			gte(usageEntry.date, from),
			and(
				eq(usageEntry.source, "import"),
				gte(usageEntry.date, `${from.slice(0, 7)}-01`),
				lt(usageEntry.date, from)
			)
		)
	);
	const [byTool, gPerKwh] = await Promise.all([
		usageDb(shard)
			.select({
				tool: usageEntry.tool,
				count: sql<number>`sum(${usageEntry.count})`,
				energyWh: sql<number>`sum(${energyWh})`,
			})
			.from(usageEntry)
			.where(inRange)
			.groupBy(usageEntry.tool)
			.orderBy(desc(sql`sum(${energyWh})`)),
		userGridIntensity(agentUser),
	]);
	return {
		days,
		from,
		gPerKwh,
		count: byTool.reduce((n, t) => n + t.count, 0),
		energyWh: byTool.reduce((n, t) => n + t.energyWh, 0),
		byTool: byTool.slice(0, MAX_TOOLS_LISTED),
	};
};

/** A JSON error response, with the header OAuth-aware clients look for on 401. */
export const errorResponse = (error: unknown): Response => {
	if (error instanceof ApiError) {
		const headers: HeadersInit =
			error.status === 401
				? { "www-authenticate": 'Bearer realm="ecoquery"' }
				: {};
		return Response.json(
			{ error: error.message },
			{ status: error.status, headers }
		);
	}
	console.error("Agent API request failed", error);
	reportServerError(error);
	return Response.json({ error: "Something went wrong." }, { status: 500 });
};
