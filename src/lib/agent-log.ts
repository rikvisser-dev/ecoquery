/**
 * Logging by agents: what an agent may send, and how it becomes a usage
 * entry. Shared by the HTTP API, the MCP server and their tests, so it must
 * not import anything that only runs on Cloudflare.
 */
import { ZodError, z } from "zod";

import type { InteractionKind } from "./impact";
import {
	energyRangeWh,
	estimateEnergyWh,
	INTERACTION_TYPES,
	impactFromEnergy,
} from "./impact";
import { kindForModel, normaliseModelId } from "./models";

/** The tool name used when an agent doesn't say which tool it is. */
export const DEFAULT_AGENT_TOOL = "AI agent";

/**
 * An agent turn reads a long context and usually runs several model calls
 * with tools in between, which is what the reasoning kind covers ("coding
 * agents or deep research steps"). So a text model's turn counts as at least
 * a reasoning prompt, even when the model on its own would be lighter.
 */
const AGENT_TEXT_KIND: InteractionKind = "text-reasoning";

const MEDIA_KINDS = new Set<InteractionKind>(["image", "video"]);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

const MAX_COUNT = 1000;
const MAX_FOOTPRINT_DAYS = 366;
const DEFAULT_FOOTPRINT_DAYS = 30;

const kindKeys = Object.keys(INTERACTION_TYPES) as [
	InteractionKind,
	...InteractionKind[],
];

export const agentLogSchema = z.object({
	count: z.number().int().min(1).max(MAX_COUNT).default(1),
	kind: z.enum(kindKeys).optional(),
	model: z.string().trim().max(100).optional(),
	tool: z.string().trim().min(1).max(60).optional(),
	date: z.string().regex(ISO_DATE).optional(),
	note: z.string().trim().max(200).optional(),
});

export type AgentLogInput = z.input<typeof agentLogSchema>;

export const footprintSchema = z.object({
	days: z
		.number()
		.int()
		.min(1)
		.max(MAX_FOOTPRINT_DAYS)
		.default(DEFAULT_FOOTPRINT_DAYS),
});

/** A usage row ready to store. */
export interface AgentEntry {
	count: number;
	date: string;
	energyWh: number;
	highWh: number;
	kind: InteractionKind;
	lowWh: number;
	model: string | null;
	note: string | null;
	tool: string;
}

/**
 * The kind for an agent's usage: what it said, else what its model implies,
 * raised to a reasoning prompt for text models (see AGENT_TEXT_KIND).
 */
export const agentKind = (
	kind: InteractionKind | undefined,
	model: string | null
): InteractionKind => {
	if (kind) {
		return kind;
	}
	if (model) {
		const fromModel = kindForModel(model);
		if (MEDIA_KINDS.has(fromModel)) {
			return fromModel;
		}
	}
	return AGENT_TEXT_KIND;
};

/** Today in UTC, as YYYY-MM-DD. */
export const isoDay = (now: Date): string => now.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;

/**
 * Validates an agent's report and works out the entry to store. Throws a
 * ZodError for bad input, including a date more than a day ahead (a day of
 * slack covers agents in time zones ahead of UTC).
 */
export const toAgentEntry = (raw: unknown, now: Date): AgentEntry => {
	const input = agentLogSchema.parse(raw);
	const date = input.date ?? isoDay(now);
	if (date > isoDay(new Date(now.getTime() + DAY_MS))) {
		throw new ZodError([
			{ code: "custom", path: ["date"], message: "can't be in the future." },
		]);
	}
	const model = input.model ? normaliseModelId(input.model) || null : null;
	const kind = agentKind(input.kind, model);
	const { lowWh, highWh } = energyRangeWh(kind, input.count);
	return {
		count: input.count,
		date,
		energyWh: estimateEnergyWh(kind, input.count),
		highWh,
		kind,
		lowWh,
		model,
		note: input.note || null,
		tool: input.tool ?? DEFAULT_AGENT_TOOL,
	};
};

const WH_PER_KWH = 1000;
const TRAILING_ZEROS = /\.0+$/u;
const ML_PER_L = 1000;
const G_PER_KG = 1000;

/** "14 Wh", "1.2 kWh": short enough for an agent's reply. */
export const shortEnergy = (wh: number): string => {
	if (wh >= WH_PER_KWH) {
		return `${(wh / WH_PER_KWH).toPrecision(3)} kWh`;
	}
	return `${wh.toPrecision(wh < 1 ? 2 : 3).replace(TRAILING_ZEROS, "")} Wh`;
};

const shortMass = (g: number): string =>
	g >= G_PER_KG ? `${(g / G_PER_KG).toPrecision(3)} kg` : `${Math.round(g)} g`;

const shortVolume = (ml: number): string =>
	ml >= ML_PER_L
		? `${(ml / ML_PER_L).toPrecision(3)} L`
		: `${Math.round(ml)} ml`;

/** "About 14 Wh (published range …), 8 g CO₂ and 82 ml of water." */
export const describeImpact = (
	{
		energyWh,
		lowWh,
		highWh,
	}: { energyWh: number; highWh: number; lowWh: number },
	gPerKwh: number
): string => {
	const impact = impactFromEnergy(energyWh, gPerKwh);
	return `About ${shortEnergy(energyWh)} (published range ${shortEnergy(lowWh)}–${shortEnergy(highWh)}), ${shortMass(impact.co2g)} CO₂ and ${shortVolume(impact.waterMl)} of water.`;
};

/** One line describing a logged entry, for an agent to read. */
export const describeEntry = (entry: AgentEntry, gPerKwh: number): string => {
	const label = INTERACTION_TYPES[entry.kind].label.toLowerCase();
	const model = entry.model ? ` (${entry.model})` : "";
	return [
		`Logged ${entry.count} × ${label}${model} for ${entry.tool} on ${entry.date}.`,
		describeImpact(entry, gPerKwh),
	].join(" ");
};

export interface Footprint {
	byTool: { tool: string; count: number; energyWh: number }[];
	count: number;
	days: number;
	energyWh: number;
	from: string;
	gPerKwh: number;
}

const uses = (n: number): string =>
	`${n.toLocaleString("en")} ${n === 1 ? "use" : "uses"}`;

/** A footprint summary in a few lines, for an agent to read. */
export const describeFootprint = (f: Footprint): string => {
	if (f.count === 0) {
		return `Nothing logged since ${f.from}.`;
	}
	const impact = impactFromEnergy(f.energyWh, f.gPerKwh);
	const period =
		f.days === 1 ? "Today" : `Last ${f.days} days (since ${f.from})`;
	const lines = [
		`${period}: ${uses(f.count)} logged, about ${shortEnergy(f.energyWh)}, ${shortMass(impact.co2g)} CO₂ and ${shortVolume(impact.waterMl)} of water.`,
	];
	for (const t of f.byTool) {
		lines.push(`- ${t.tool}: ${uses(t.count)}, ${shortEnergy(t.energyWh)}`);
	}
	return lines.join("\n");
};

/** The first day counted in a footprint of `days` days ending today. */
export const footprintStart = (days: number, now: Date): string =>
	isoDay(new Date(now.getTime() - (days - 1) * DAY_MS));

/** The interaction kinds, described for an agent choosing one. */
export const describeKinds = (): string =>
	kindKeys
		.map((key) => {
			const t = INTERACTION_TYPES[key];
			const { lowWh, highWh } = energyRangeWh(key, 1);
			return `- ${key}: ${t.label}. ${t.description}. About ${shortEnergy(estimateEnergyWh(key, 1))} per ${t.unit} (${shortEnergy(lowWh)}–${shortEnergy(highWh)}).`;
		})
		.join("\n");
