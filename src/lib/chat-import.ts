/**
 * Chat imports: the counts the ecoquery CLI sends after reading a ChatGPT or
 * Claude data export on the user's own computer. The export itself never
 * reaches the server, only responses per day and model. Shared by the HTTP
 * API and its tests, so it must not import anything that only runs on
 * Cloudflare.
 */
import { z } from "zod";

import { describeImpact, isoDay } from "./agent-log";
import type { InteractionKind } from "./impact";
import {
	energyRangeWh,
	estimateEnergyWh,
	IMPORT_KIND,
	INTERACTION_TYPES,
} from "./impact";
import { kindForModel, normaliseModelId } from "./models";

export const PROVIDERS = { chatgpt: "ChatGPT", claude: "Claude" } as const;

export type Provider = keyof typeof PROVIDERS;

const providerKeys = Object.keys(PROVIDERS) as [Provider, ...Provider[]];

export const providerSchema = z.enum(providerKeys);

const kindKeys = Object.keys(INTERACTION_TYPES) as [
	InteractionKind,
	...InteractionKind[],
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const DAY_MS = 86_400_000;
/** Years of daily counts for every model a heavy user has tried */
const MAX_DAYS = 20_000;
const MAX_COUNT_PER_DAY = 1_000_000;
const MAX_CONVERSATIONS = 10_000_000;

/** A real calendar day, so "2024-02-31" is refused rather than stored. */
const isRealDay = (date: string): boolean => {
	const time = Date.parse(`${date}T00:00:00Z`);
	return !Number.isNaN(time) && isoDay(new Date(time)) === date;
};

/** What the CLI sends: POST /api/v1/imports. */
export const chatImportSchema = z.object({
	provider: providerSchema,
	fileName: z.string().trim().max(200).default(""),
	conversations: z.number().int().min(0).max(MAX_CONVERSATIONS),
	days: z
		.array(
			z.object({
				date: z.string().regex(ISO_DATE).refine(isRealDay, "Not a real date."),
				count: z.number().int().min(1).max(MAX_COUNT_PER_DAY),
				/** As the export names it. Left out when it doesn't. */
				model: z.string().max(100).nullish(),
				/** Only for what isn't a text response, such as "image" */
				kind: z.enum(kindKeys).optional(),
			})
		)
		.min(1)
		.max(MAX_DAYS),
});

export type ChatImportInput = z.input<typeof chatImportSchema>;

/** A month's total for one kind and model, stored on the 1st of the month. */
export interface ImportRow {
	count: number;
	date: string;
	energyWh: number;
	kind: InteractionKind;
	model: string | null;
}

/** An import ready to store, with its estimated energy. */
export interface ChatImport {
	conversations: number;
	energyWh: number;
	fileName: string;
	firstDate: string;
	highWh: number;
	/** Generated images, also counted in `responses` */
	images: number;
	lastDate: string;
	lowWh: number;
	provider: Provider;
	/** Every use found: text responses and images. Stored on chat_import. */
	responses: number;
	rows: ImportRow[];
}

/**
 * The model a response came from, or null when the export doesn't say.
 * ChatGPT's "auto" means it picked a model without naming it.
 */
export const importModel = (raw: string | null | undefined): string | null => {
	if (!raw) {
		return null;
	}
	const model = normaliseModelId(raw);
	return model === "" || model === "auto" ? null : model;
};

/**
 * The kind of a counted response: what the CLI said (images), else what its
 * model implies, else a standard chat prompt.
 */
export const importKind = (
	kind: InteractionKind | undefined,
	model: string | null
): InteractionKind => {
	if (kind) {
		return kind;
	}
	return model ? kindForModel(model) : IMPORT_KIND;
};

/**
 * Validates an upload and collapses its days into monthly rows, which keeps
 * row counts (and D1 statements) small. Throws a ZodError for bad input,
 * including days after tomorrow (a day of slack covers time zones ahead of
 * UTC).
 */
export const toChatImport = (raw: unknown, now: Date): ChatImport => {
	const latest = isoDay(new Date(now.getTime() + DAY_MS));
	const input = chatImportSchema
		.refine((i) => i.days.every((d) => d.date <= latest), {
			message: `Dates can't be later than ${latest}.`,
			path: ["days"],
		})
		.parse(raw);

	const monthly = new Map<string, Omit<ImportRow, "energyWh">>();
	let images = 0;
	for (const day of input.days) {
		const model = importModel(day.model);
		const kind = importKind(day.kind, model);
		const date = `${day.date.slice(0, 7)}-01`;
		const key = `${date}|${kind}|${model ?? ""}`;
		const row = monthly.get(key) ?? { date, kind, model, count: 0 };
		row.count += day.count;
		monthly.set(key, row);
		if (kind === "image") {
			images += day.count;
		}
	}

	const rows = [...monthly.values()].map((r) => ({
		...r,
		energyWh: estimateEnergyWh(r.kind, r.count),
	}));
	const dates = input.days.map((d) => d.date);
	dates.sort();
	const ranges = rows.map((r) => energyRangeWh(r.kind, r.count));
	return {
		provider: input.provider,
		fileName: input.fileName,
		conversations: input.conversations,
		firstDate: dates[0],
		lastDate: dates.at(-1) ?? dates[0],
		responses: rows.reduce((n, r) => n + r.count, 0),
		images,
		energyWh: rows.reduce((n, r) => n + r.energyWh, 0),
		lowWh: ranges.reduce((n, r) => n + r.lowWh, 0),
		highWh: ranges.reduce((n, r) => n + r.highWh, 0),
		rows,
	};
};

const counted = (n: number, singular: string, plural = `${singular}s`) =>
	`${n.toLocaleString("en")} ${n === 1 ? singular : plural}`;

/** A few sentences about a saved import, for the CLI and agents to show. */
export const describeImport = (
	saved: ChatImport & { replaced: boolean },
	gPerKwh: number
): string => {
	const app = PROVIDERS[saved.provider];
	const responses = counted(saved.responses - saved.images, "response");
	const what =
		saved.images > 0
			? `${responses} and ${counted(saved.images, "image")}`
			: responses;
	const lines = [
		`Imported ${what} from ${counted(saved.conversations, "conversation")} in your ${app} export, ${saved.firstDate} to ${saved.lastDate}.`,
		describeImpact(saved, gPerKwh),
	];
	if (saved.replaced) {
		lines.push(
			`This replaces your earlier ${app} import: exports are cumulative, so nothing is counted twice.`
		);
	}
	return lines.join(" ");
};

/** An import as its owner sees it listed. */
export interface ImportListing {
	conversations: number;
	createdAt: Date;
	fileName: string;
	firstDate: string | null;
	lastDate: string | null;
	provider: Provider;
	responses: number;
}

/** "4,247 uses, 2024-01-03 to 2026-12-14" */
const usesAndRange = (i: ImportListing): string => {
	const range = i.firstDate ? `, ${i.firstDate} to ${i.lastDate}` : "";
	return `${counted(i.responses, "use")}${range}`;
};

const describeListing = (i: ImportListing): string => {
	const file = i.fileName ? ` from ${i.fileName}` : "";
	return `${PROVIDERS[i.provider]}: ${usesAndRange(i)}. Imported ${isoDay(new Date(i.createdAt))}${file}.`;
};

/** The user's imports, one per line. */
export const describeImports = (imports: ImportListing[]): string =>
	imports.length === 0
		? "No chat imports yet. Import a ChatGPT or Claude data export with `ecoquery import <file>`."
		: imports.map(describeListing).join("\n");

/** What removing an import took away. */
export const describeRemoved = (removed: ImportListing): string =>
	`Removed your ${PROVIDERS[removed.provider]} import: ${usesAndRange(removed)}.`;
