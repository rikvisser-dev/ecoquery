/**
 * Exports of everything stored about a user's usage, through the HTTP API
 * (and so the CLI) and the MCP server. Shared with their tests, so it must
 * not import anything that only runs on Cloudflare.
 */
import { z } from "zod";

import { isoDay } from "./agent-log";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

const FORMATS = ["json", "csv"] as const;

export type ExportFormat = (typeof FORMATS)[number];

/** Most entries one MCP reply holds, so it fits in an agent's context */
export const MAX_TOOL_ENTRIES = 1000;

const range = {
	from: z.string().regex(ISO_DATE, "Use YYYY-MM-DD.").optional(),
	to: z.string().regex(ISO_DATE, "Use YYYY-MM-DD.").optional(),
};

const inOrder = ({ from, to }: { from?: string; to?: string }) =>
	!(from && to && from > to);

const ORDER_ERROR = { message: "can't be after to.", path: ["from"] };

/** GET /api/v1/export: JSON unless asked for CSV. Dates are inclusive. */
export const exportQuerySchema = z
	.object({ format: z.enum(FORMATS).default("json"), ...range })
	.refine(inOrder, ORDER_ERROR);

/** The MCP tool: CSV unless asked for JSON, since it costs agents fewer tokens. */
export const exportToolSchema = z
	.object({ format: z.enum(FORMATS).default("csv"), ...range })
	.refine(inOrder, ORDER_ERROR);

export type ExportQuery = z.output<typeof exportQuerySchema>;

/** One usage row, with its energy from the current estimates. */
export interface ExportedEntry {
	count: number;
	date: string;
	energyWh: number;
	kind: string;
	model: string | null;
	note: string | null;
	source: string;
	tool: string;
}

export interface UsageExport {
	entries: ExportedEntry[];
	imports: unknown[];
	settings: {
		grid: string;
		monthlyBudgetWh: number | null;
		role: string | null;
	};
	/** True when a limit left older entries out */
	truncated: boolean;
}

const CSV_HEADER = [
	"date",
	"source",
	"tool",
	"kind",
	"model",
	"count",
	"energy_wh",
	"note",
];
const CSV_SPECIAL = /[",\n\r]/u;

const csvCell = (value: unknown): string => {
	const s = value === null || value === undefined ? "" : String(value);
	return CSV_SPECIAL.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Entries as CSV, a header line first and a newline after every row. */
export const usageCsv = (entries: ExportedEntry[]): string =>
	[
		CSV_HEADER,
		...entries.map((e) => [
			e.date,
			e.source,
			e.tool,
			e.kind,
			e.model,
			e.count,
			e.energyWh,
			e.note,
		]),
	]
		.map((row) => `${row.map(csvCell).join(",")}\n`)
		.join("");

/** The export in the format asked for. JSON leaves out `truncated`. */
export const formatExport = (
	{ entries, imports, settings }: UsageExport,
	format: ExportFormat
): string =>
	format === "csv"
		? usageCsv(entries)
		: JSON.stringify({ entries, imports, settings });

/** A copy of a list ordered newest first, turned round to oldest first. */
export const oldestFirst = <T>(newestFirst: readonly T[]): T[] => {
	const entries = [...newestFirst];
	entries.reverse();
	return entries;
};

/**
 * Up to `limit` entries from a list ordered newest first, returned oldest
 * first. A day the limit cuts through is left out whole, unless it is the
 * only day, so asking again with `to` set to the day before the first entry
 * picks up exactly where this left off.
 */
export const newestEntries = <T extends { date: string }>(
	newestFirst: T[],
	limit: number
): { entries: T[]; truncated: boolean } => {
	const next = newestFirst[limit];
	if (!next) {
		return { entries: oldestFirst(newestFirst), truncated: false };
	}
	const kept = newestFirst.slice(0, limit);
	const wholeDays = kept.filter((e) => e.date !== next.date);
	const entries = wholeDays.length > 0 ? wholeDays : kept;
	return { entries: oldestFirst(entries), truncated: true };
};

const DAY_MS = 86_400_000;

const dayBefore = (date: string): string =>
	isoDay(new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS));

/** One line on what an export holds, for an agent to read before the data. */
export const describeExport = ({ entries, truncated }: UsageExport): string => {
	const [first] = entries;
	const last = entries.at(-1);
	if (!(first && last)) {
		return "No usage stored in that range.";
	}
	const n = entries.length.toLocaleString("en");
	const span = `${n} ${entries.length === 1 ? "entry" : "entries"}, ${first.date} to ${last.date}. Energy is in Wh, from the current estimates.`;
	return truncated
		? `The newest ${span} For older entries, call export_usage again with to set to ${dayBefore(first.date)}, or run \`ecoquery export\` in a terminal to get everything at once.`
		: span;
};
