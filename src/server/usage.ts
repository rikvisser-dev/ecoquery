import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, getTableColumns, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { chatImport, usageEntry, userSettings } from "#/db/schema";
import { usageDb } from "#/db/shards";
import {
	DEFAULT_GRID,
	estimateEnergyWh,
	GRIDS,
	INTERACTION_TYPES,
	totalWhPerUnit,
} from "#/lib/impact";
import { normaliseModelId } from "#/lib/models";
import { requireUser } from "./auth";
import { limitWrites } from "./rate-limit";

const kindSchema = z.enum(
	Object.keys(INTERACTION_TYPES) as [keyof typeof INTERACTION_TYPES]
);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const modelSchema = z
	.string()
	.trim()
	.max(60)
	.transform((m) => normaliseModelId(m) || null)
	.nullish();

/**
 * D1 allows at most 100 bound parameters per statement. A usage_entry row
 * binds up to 12 values, so 8 rows per insert stays under the limit.
 */
const ROWS_PER_INSERT = 8;

/**
 * Energy for a row, worked out from its count with the current model rather
 * than read from the stored `energy_wh`, so revised figures apply to past
 * usage too. The coefficients are numbers from our own code, not user input.
 */
export const energyWh = sql<number>`(${usageEntry.count} * case ${usageEntry.kind} ${sql.raw(
	Object.keys(INTERACTION_TYPES)
		.map((k) => `when '${k}' then ${totalWhPerUnit(k)}`)
		.join(" ")
)} else 0 end)`;

/** A usage row, with its energy from the current model. */
const entryColumns = { ...getTableColumns(usageEntry), energyWh };

function chunk<T>(items: T[], size: number): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < items.length; i += size) {
		out.push(items.slice(i, i + size));
	}
	return out;
}

export const getDashboard = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.handler(async ({ context }) => {
		const db = usageDb(context.shard);
		const { userId } = context;
		const mine = eq(usageEntry.userId, userId);
		const month = sql<string>`substr(${usageEntry.date}, 1, 7)`;

		// One round trip to D1 for the whole dashboard.
		const [totals, byMonth, byKind, byTool, byModel, recent, imports] =
			await db.batch([
				db
					.select({
						energyWh: sql<number>`coalesce(sum(${energyWh}), 0)`,
						count: sql<number>`coalesce(sum(${usageEntry.count}), 0)`,
					})
					.from(usageEntry)
					.where(mine),
				db
					.select({
						month,
						energyWh: sql<number>`sum(${energyWh})`,
						count: sql<number>`sum(${usageEntry.count})`,
					})
					.from(usageEntry)
					.where(mine)
					.groupBy(month)
					.orderBy(month),
				db
					.select({
						kind: usageEntry.kind,
						energyWh: sql<number>`sum(${energyWh})`,
						count: sql<number>`sum(${usageEntry.count})`,
					})
					.from(usageEntry)
					.where(mine)
					.groupBy(usageEntry.kind),
				db
					.select({
						tool: usageEntry.tool,
						energyWh: sql<number>`sum(${energyWh})`,
					})
					.from(usageEntry)
					.where(mine)
					.groupBy(usageEntry.tool)
					.orderBy(desc(sql`sum(${energyWh})`)),
				// Null model: usage logged without saying which model
				db
					.select({
						model: usageEntry.model,
						tool: sql<string>`min(${usageEntry.tool})`,
						kind: usageEntry.kind,
						energyWh: sql<number>`sum(${energyWh})`,
						count: sql<number>`sum(${usageEntry.count})`,
					})
					.from(usageEntry)
					.where(mine)
					.groupBy(usageEntry.model, usageEntry.kind)
					.orderBy(desc(sql`sum(${energyWh})`)),
				db
					.select(entryColumns)
					.from(usageEntry)
					.where(and(mine, ne(usageEntry.source, "import")))
					.orderBy(desc(usageEntry.date), desc(usageEntry.id))
					.limit(20),
				db
					.select()
					.from(chatImport)
					.where(eq(chatImport.userId, userId))
					.orderBy(desc(chatImport.createdAt)),
			]);

		return {
			totals: totals[0],
			byMonth,
			byKind,
			byTool,
			byModel,
			recent,
			imports,
		};
	});

export const getImports = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.handler(({ context }) =>
		usageDb(context.shard)
			.select()
			.from(chatImport)
			.where(eq(chatImport.userId, context.userId))
			.orderBy(desc(chatImport.createdAt))
	);

export const addManualEntry = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(
		z.object({
			date: dateSchema,
			tool: z.string().trim().min(1).max(60),
			kind: kindSchema,
			model: modelSchema,
			count: z.number().int().min(1).max(100_000),
			note: z.string().trim().max(200).optional(),
		})
	)
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		await db.insert(usageEntry).values({
			userId: context.userId,
			source: "manual",
			date: data.date,
			tool: data.tool,
			kind: data.kind,
			model: data.model ?? null,
			count: data.count,
			energyWh: estimateEnergyWh(data.kind, data.count),
			note: data.note || null,
		});
	});

export const deleteEntry = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(z.object({ id: z.number().int() }))
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		await db
			.delete(usageEntry)
			.where(
				and(eq(usageEntry.id, data.id), eq(usageEntry.userId, context.userId))
			);
	});

const importSchema = z.object({
	provider: z.enum(["chatgpt", "claude"]),
	fileName: z.string().max(200),
	conversations: z.number().int().min(0),
	days: z
		.array(
			z.object({
				date: dateSchema,
				kind: kindSchema,
				model: modelSchema,
				count: z.number().int().min(1),
			})
		)
		.min(1)
		.max(20_000),
});

/**
 * Stores an export as monthly aggregates. Re-importing the same provider
 * replaces the earlier import, since exports are cumulative. Everything runs
 * in a single D1 batch, which is atomic.
 */
export const saveImport = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(importSchema)
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		const { userId } = context;
		const importId = crypto.randomUUID();
		const tool = data.provider === "chatgpt" ? "ChatGPT" : "Claude";
		const dates = data.days.map((d) => d.date).sort();

		// Collapse days to months: keeps row counts (and D1 statements) small.
		const monthly = new Map<
			string,
			{ date: string; kind: string; model: string | null; count: number }
		>();
		for (const d of data.days) {
			const date = `${d.date.slice(0, 7)}-01`;
			const model = d.model ?? null;
			const key = `${date}|${d.kind}|${model ?? ""}`;
			const row = monthly.get(key) ?? {
				date,
				kind: d.kind,
				model,
				count: 0,
			};
			row.count += d.count;
			monthly.set(key, row);
		}
		const rows = [...monthly.values()].map((r) => ({
			userId,
			source: "import" as const,
			importId,
			date: r.date,
			tool,
			kind: r.kind,
			model: r.model,
			count: r.count,
			energyWh: estimateEnergyWh(r.kind, r.count),
		}));
		const responses = rows.reduce((n, r) => n + r.count, 0);

		const previousImports = db
			.select({ id: chatImport.id })
			.from(chatImport)
			.where(
				and(
					eq(chatImport.userId, userId),
					eq(chatImport.provider, data.provider)
				)
			);

		await db.batch([
			db
				.delete(usageEntry)
				.where(
					and(
						eq(usageEntry.userId, userId),
						inArray(usageEntry.importId, previousImports)
					)
				),
			db
				.delete(chatImport)
				.where(
					and(
						eq(chatImport.userId, userId),
						eq(chatImport.provider, data.provider)
					)
				),
			db.insert(chatImport).values({
				id: importId,
				userId,
				provider: data.provider,
				fileName: data.fileName,
				conversations: data.conversations,
				responses,
				firstDate: dates[0],
				lastDate: dates.at(-1),
			}),
			...chunk(rows, ROWS_PER_INSERT).map((c) =>
				db.insert(usageEntry).values(c)
			),
		]);

		return { responses };
	});

export const deleteImport = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		await db.batch([
			db
				.delete(usageEntry)
				.where(
					and(
						eq(usageEntry.importId, data.id),
						eq(usageEntry.userId, context.userId)
					)
				),
			db
				.delete(chatImport)
				.where(
					and(eq(chatImport.id, data.id), eq(chatImport.userId, context.userId))
				),
		]);
	});

const DEFAULT_SETTINGS = { grid: DEFAULT_GRID, monthlyBudgetWh: null } as {
	grid: string;
	monthlyBudgetWh: number | null;
};

export const getSettings = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.handler(async ({ context }) => {
		const db = usageDb(context.shard);
		const [row] = await db
			.select({
				grid: userSettings.grid,
				monthlyBudgetWh: userSettings.monthlyBudgetWh,
			})
			.from(userSettings)
			.where(eq(userSettings.userId, context.userId));
		return row ?? DEFAULT_SETTINGS;
	});

export const saveSettings = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(
		z.object({
			grid: z.enum(Object.keys(GRIDS) as [keyof typeof GRIDS]),
			monthlyBudgetWh: z.number().positive().max(10_000_000).nullable(),
		})
	)
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		await db
			.insert(userSettings)
			.values({ userId: context.userId, ...data })
			.onConflictDoUpdate({ target: userSettings.userId, set: data });
	});

const PAGE_SIZE = 25;

/** Entries logged by hand or by an agent, newest first, one page at a time. */
export const getHistory = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.validator(
		z.object({
			page: z.number().int().min(1).max(10_000),
			tool: z.string().max(60).optional(),
		})
	)
	.handler(async ({ context, data }) => {
		const db = usageDb(context.shard);
		const mine = and(
			eq(usageEntry.userId, context.userId),
			ne(usageEntry.source, "import")
		);
		const where = data.tool ? and(mine, eq(usageEntry.tool, data.tool)) : mine;

		const [entries, total, tools] = await db.batch([
			db
				.select(entryColumns)
				.from(usageEntry)
				.where(where)
				.orderBy(desc(usageEntry.date), desc(usageEntry.id))
				.limit(PAGE_SIZE)
				.offset((data.page - 1) * PAGE_SIZE),
			db
				.select({
					count: sql<number>`count(*)`,
					energyWh: sql<number>`coalesce(sum(${energyWh}), 0)`,
				})
				.from(usageEntry)
				.where(where),
			db
				.selectDistinct({ tool: usageEntry.tool })
				.from(usageEntry)
				.where(mine)
				.orderBy(usageEntry.tool),
		]);

		return {
			entries,
			total: total[0].count,
			energyWh: total[0].energyWh,
			pages: Math.max(1, Math.ceil(total[0].count / PAGE_SIZE)),
			tools: tools.map((t) => t.tool),
		};
	});

/** Everything stored about the signed-in user's usage, for download. */
export const exportMyData = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.handler(async ({ context }) => {
		const db = usageDb(context.shard);
		const { userId } = context;
		const [entries, imports, settings] = await db.batch([
			db
				.select({
					date: usageEntry.date,
					source: usageEntry.source,
					tool: usageEntry.tool,
					kind: usageEntry.kind,
					model: usageEntry.model,
					count: usageEntry.count,
					energyWh,
					note: usageEntry.note,
				})
				.from(usageEntry)
				.where(eq(usageEntry.userId, userId))
				.orderBy(usageEntry.date, usageEntry.id),
			db
				.select({
					provider: chatImport.provider,
					fileName: chatImport.fileName,
					conversations: chatImport.conversations,
					responses: chatImport.responses,
					firstDate: chatImport.firstDate,
					lastDate: chatImport.lastDate,
				})
				.from(chatImport)
				.where(eq(chatImport.userId, userId)),
			db
				.select({
					grid: userSettings.grid,
					monthlyBudgetWh: userSettings.monthlyBudgetWh,
				})
				.from(userSettings)
				.where(eq(userSettings.userId, userId)),
		]);
		return { entries, imports, settings: settings[0] ?? DEFAULT_SETTINGS };
	});

/** Removes all usage data but keeps the account. */
export const deleteMyUsage = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.handler(async ({ context }) => {
		const db = usageDb(context.shard);
		await db.batch([
			db.delete(usageEntry).where(eq(usageEntry.userId, context.userId)),
			db.delete(chatImport).where(eq(chatImport.userId, context.userId)),
		]);
	});
