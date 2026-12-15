/**
 * Personal insights for the signed-in dashboard: which models and kinds of
 * use drive someone's footprint, and which changes would save the most.
 *
 * Everything is worked out from the same coefficients as the totals
 * (impact.ts). Savings are per average month of the user's own usage, and
 * each one states its assumption ("if half of these…") in the text, because
 * nobody can know from counts alone which prompts needed the heavier model.
 *
 * The arithmetic follows the usage. The steps under each tip follow what the
 * person mainly uses AI for (role.ts, advice.ts): their own choice, or else
 * what their usage points to.
 */
import type { Advice } from "./advice";
import { howFor } from "./advice";
import type { InteractionKind } from "./impact";
import {
	AGENT_SESSION,
	formatEnergy,
	INTERACTION_TYPES,
	totalWhPerUnit,
} from "./impact";
import { modelInfo, modelLabel } from "./models";
import type { MonthRow } from "./months";
import { daysInMonth } from "./months";
import type { Role } from "./role";
import { roleInUse, usageMix } from "./role";

export interface KindRow {
	count: number;
	energyWh: number;
	kind: string;
}

export interface ModelRow extends KindRow {
	/** The part of `count` that agents logged */
	agentCount: number;
	/** Null when the usage was logged without a model */
	model: string | null;
	tool: string;
}

export interface ToolRow {
	/** The part of `count` that agents logged */
	agentCount: number;
	count: number;
	energyWh: number;
	tool: string;
}

export interface UsageSummary {
	/** Monthly energy budget in Wh, if the user set one */
	budgetWh: number | null;
	byKind: KindRow[];
	byModel: ModelRow[];
	byMonth: MonthRow[];
	byTool: ToolRow[];
	/** Day of the current month, 1 to 31 */
	day: number;
	/** Current month, YYYY-MM */
	month: string;
	/** What the user said they mainly use AI for (role.ts), if they did */
	role: string | null;
}

/** What the insights read, from the dashboard's data and the user's settings. */
export const usageSummary = (
	data: Omit<UsageSummary, "budgetWh" | "role">,
	settings: { monthlyBudgetWh: number | null; role: string | null }
): UsageSummary => ({
	budgetWh: settings.monthlyBudgetWh,
	byKind: data.byKind,
	byModel: data.byModel,
	byMonth: data.byMonth,
	byTool: data.byTool,
	day: data.day,
	month: data.month,
	role: settings.role,
});

export type InsightIcon = InteractionKind | "bolt" | "cloud";

export interface Insight {
	/** Dataset records a claim in the text or the steps rests on */
	basis?: readonly string[];
	body: string;
	icon: InsightIcon;
	id: string;
	/** Energy an average month would save, in Wh. Absent for plain facts. */
	savingWh?: number;
	/** How to go about it, worded for the user's role */
	steps?: readonly string[];
	title: string;
	tone: "warning" | "saving" | "info";
}

/** Energy to answer one request, without the training share. */
const answerWh = (kind: string): number =>
	INTERACTION_TYPES[kind as InteractionKind]?.whPerUnit ?? 0;

const isKind = (kind: string): kind is InteractionKind =>
	kind in INTERACTION_TYPES;

/** Kind to move to for everyday work, and how it is described. */
const LIGHTER_KIND: Partial<
	Record<InteractionKind, { kind: InteractionKind; name: string }>
> = {
	"text-reasoning": { kind: "text-standard", name: "a standard chat model" },
	"text-standard": { kind: "text-short", name: 'a small or "mini" model' },
};

/** Share of requests assumed movable to the lighter option. */
const MOVABLE_SHARE: Partial<Record<InteractionKind, number>> = {
	"text-reasoning": 0.5,
	"text-standard": 1 / 3,
};

const SHARE_WORDS = new Map([
	[0.5, "half"],
	[1 / 3, "a third"],
	[0.25, "a quarter"],
]);

/** Model swaps listed at most, biggest saving first. */
const MAX_MODEL_SWAPS = 3;
/** Months compared with the latest full month when describing the trend. */
const TREND_MONTHS = 3;
/** A change smaller than this, either way, counts as steady. */
const TREND_THRESHOLD = 0.2;
/** Share of energy above share of requests that makes a model worth naming. */
const OUTSIZED_GAP = 0.2;
/** Share of text requests without a model above which to ask for one. */
const UNKNOWN_MODEL_SHARE = 0.5;
/**
 * What a text turn logged by an agent counts as (AGENT_TEXT_KIND in
 * agent-log.ts), whichever model ran it. So a lighter model saves nothing
 * here, and the changes that count are fewer turns, or asking elsewhere.
 */
const AGENT_KIND: InteractionKind = "text-reasoning";
/** Share of agent turns assumed to be questions a chat could have answered. */
const AGENT_QUESTION_SHARE = 0.1;
/** Agents named in a tip; with more than this, "your agents". */
const MAX_AGENTS_NAMED = 2;
/** Suggested budget, as a share of a typical month. */
const SUGGESTED_BUDGET_SHARE = 0.8;

const pct = (share: number) => `${Math.round(share * 100)}%`;
const times = (a: number, b: number) => Math.round(a / b).toLocaleString();
const perMonth = (n: number) =>
	n < 10 ? n.toFixed(1).replace(".0", "") : Math.round(n).toLocaleString();

const sum = <T>(rows: T[], pick: (row: T) => number) =>
	rows.reduce((n, r) => n + pick(r), 0);

/** The steps for a change, and the records they rest on, for this role. */
const how = (advice: Advice, role: Role): Pick<Insight, "basis" | "steps"> => {
	const { basis, steps } = howFor(advice, role);
	return basis ? { basis, steps } : { steps };
};

/** Prompts typed into a chat: what is left of a row without its agent turns. */
const typedCount = (row: ModelRow): number =>
	row.kind === AGENT_KIND ? row.count - row.agentCount : row.count;

/** Text turns agents logged, which count as reasoning prompts. */
const agentTurns = (s: UsageSummary): number =>
	sum(
		s.byModel.filter((m) => m.kind === AGENT_KIND),
		(m) => m.agentCount
	);

/** Months with any usage, so averages are not diluted by gaps. */
const activeMonths = (rows: MonthRow[]) =>
	Math.max(1, rows.filter((r) => r.count > 0).length);

const modelSwap = (
	row: ModelRow,
	months: number,
	role: Role
): Insight | null => {
	if (!isKind(row.kind)) {
		return null;
	}
	const generic = LIGHTER_KIND[row.kind];
	const share = MOVABLE_SHARE[row.kind];
	const count = typedCount(row);
	if (!(generic && share && count > 0)) {
		return null;
	}
	const info = row.model ? modelInfo(row.model) : undefined;
	const lighter = info?.lighter ? modelInfo(info.lighter) : undefined;
	const target = lighter
		? { kind: lighter.kind, name: lighter.label }
		: generic;
	const savingWh =
		(count / months) * share * (answerWh(row.kind) - answerWh(target.kind));
	if (savingWh <= 0) {
		return null;
	}

	const shareWords = SHARE_WORDS.get(share) ?? pct(share);
	const kindName = INTERACTION_TYPES[row.kind].label.toLowerCase();
	const factor = times(answerWh(row.kind), answerWh(target.kind));
	const subject = row.model ? modelLabel(row.model) : null;
	const what = subject ? `${subject} prompts` : `${kindName}s`;
	const counted = subject
		? `${subject} counts as a ${kindName} here, which takes about ${factor} times the energy of ${target.name} to answer.`
		: `A ${kindName} takes about ${factor} times the energy of ${target.name} to answer.`;

	return {
		id: `swap-${row.model ?? row.kind}`,
		icon: row.kind,
		tone: "saving",
		title: `Move ${shareWords} of your ${what} to ${target.name}`,
		body: `${counted} You send about ${perMonth(count / months)} a month. If ${shareWords} of them went to ${target.name}, you would save about ${formatEnergy(savingWh)} a month. The training share each prompt carries stays the same.`,
		savingWh,
		...how(row.kind === "text-reasoning" ? "reasoning" : "standard", role),
	};
};

const modelSwaps = (s: UsageSummary, months: number, role: Role): Insight[] => {
	const swaps = s.byModel
		.map((row) => modelSwap(row, months, role))
		.filter((i): i is Insight => i !== null);
	swaps.sort((a, b) => (b.savingWh ?? 0) - (a.savingWh ?? 0));
	return swaps.slice(0, MAX_MODEL_SWAPS);
};

/** "Claude Code", "Claude Code and Cursor", or "your agents" for more. */
const agentNames = (s: UsageSummary): string => {
	const agents = s.byTool.filter((t) => t.agentCount > 0);
	if (agents.length === 0 || agents.length > MAX_AGENTS_NAMED) {
		return "your agents";
	}
	agents.sort((a, b) => b.agentCount - a.agentCount);
	return agents.map((t) => t.tool).join(" and ");
};

/**
 * For usage agents log. A lighter model doesn't change what a turn counts as,
 * so the saving that can be counted is in turns that needed no agent, and the
 * rest is said without a figure.
 */
const agentTips = (s: UsageSummary, months: number, role: Role): Insight[] => {
	const turns = agentTurns(s);
	if (turns === 0) {
		return [];
	}
	const where = agentNames(s);
	const standard = answerWh("text-standard");
	const savingWh =
		(turns / months) * AGENT_QUESTION_SHARE * (answerWh(AGENT_KIND) - standard);
	return [
		{
			id: "agent-questions",
			icon: AGENT_KIND,
			tone: "saving",
			title: `Ask quick questions in a chat, not in ${where}`,
			body: `A turn in ${where} counts as a long or reasoning prompt here, about ${times(answerWh(AGENT_KIND), standard)} times the energy of a standard chat prompt to answer, because an agent rereads a long context and usually makes several model calls. You log about ${perMonth(turns / months)} turns a month. If one in ten were questions a chat could have answered, asking them there would save about ${formatEnergy(savingWh)} a month.`,
			savingWh,
			...how("agent-questions", role),
		},
		{
			id: "agent-sessions",
			icon: AGENT_KIND,
			tone: "info",
			title: "Agent turns are not equal, and your total can't tell them apart",
			body: `Each one counts here as ${formatEnergy(totalWhPerUnit(AGENT_KIND))}, however long it ran. Two developers who worked out their own Claude Code use put a median session at ${formatEnergy(AGENT_SESSION.lowWh)} and at ${formatEnergy(AGENT_SESSION.highWh)}: the heavier one ran sessions of about ten million tokens, with subagents. Both are estimates from token counts, not measurements, so these habits cut energy this page cannot count.`,
			...how("agent-sessions", role),
			basis: AGENT_SESSION.basis,
		},
	];
};

const mediaTips = (s: UsageSummary, months: number, role: Role): Insight[] => {
	const out: Insight[] = [];
	const images = s.byKind.find((k) => k.kind === "image")?.count ?? 0;
	const clips = s.byKind.find((k) => k.kind === "video")?.count ?? 0;
	const standard = answerWh("text-standard");

	if (clips > 0) {
		const savingWh = (clips / months) * 0.5 * totalWhPerUnit("video");
		out.push({
			id: "video-drafts",
			icon: "video",
			tone: "saving",
			title: "Draft video with stills first",
			body: `Each clip uses about as much as ${times(answerWh("video"), standard)} standard prompts, and you make about ${perMonth(clips / months)} a month. If half were drafts you could have planned with a still image, skipping them would save about ${formatEnergy(savingWh)} a month.`,
			savingWh,
			...how("video", role),
		});
	}
	if (images > 0) {
		const savingWh = (images / months) * 0.25 * totalWhPerUnit("image");
		out.push({
			id: "image-regenerations",
			icon: "image",
			tone: "saving",
			title: "Ask for one image, not four",
			body: `Each image costs about ${times(answerWh("image"), standard)} standard prompts. You make about ${perMonth(images / months)} a month; if a quarter were regenerations a more precise description would have avoided, that is ${formatEnergy(savingWh)} a month.`,
			savingWh,
			...how("image", role),
		});
	}
	return out;
};

/** Follow-up corrections a clearer first prompt would avoid. */
const askOnceTip = (
	s: UsageSummary,
	months: number,
	role: Role
): Insight | null => {
	const chat = s.byKind.filter((k) => k.kind.startsWith("text-"));
	const prompts = sum(chat, (k) => k.count);
	if (prompts === 0) {
		return null;
	}
	const followUpShare = 0.1;
	const savingWh =
		(sum(chat, (k) => k.count * totalWhPerUnit(k.kind)) / months) *
		followUpShare;
	return {
		id: "ask-once",
		icon: "text-standard",
		tone: "saving",
		title: "Ask once, well",
		body: `Every correction is a whole new prompt, training share and all. If one in ten of your ${perMonth(prompts / months)} prompts a month was a follow-up that context, format and length up front would have avoided, that is ${formatEnergy(savingWh)} a month.`,
		savingWh,
		...how("ask-once", role),
	};
};

const paceInsight = (s: UsageSummary): Insight | null => {
	const thisMonth = s.byMonth.find((m) => m.month === s.month)?.energyWh ?? 0;
	if (!s.budgetWh || thisMonth === 0) {
		return null;
	}
	const days = daysInMonth(s.month);
	const day = Math.min(Math.max(s.day, 1), days);
	const projected = (thisMonth / day) * days;
	if (thisMonth > s.budgetWh) {
		return {
			id: "pace",
			icon: "bolt",
			tone: "warning",
			title: "Already over this month's budget",
			body: `You have used ${formatEnergy(thisMonth)} against a budget of ${formatEnergy(s.budgetWh)}. At this pace the month ends near ${formatEnergy(projected)}.`,
		};
	}
	if (projected > s.budgetWh) {
		const perDay = (s.budgetWh - thisMonth) / Math.max(1, days - day);
		return {
			id: "pace",
			icon: "bolt",
			tone: "warning",
			title: "On pace to go over budget",
			body: `At this month's pace you will use about ${formatEnergy(projected)}, ${formatEnergy(projected - s.budgetWh)} over your ${formatEnergy(s.budgetWh)} budget. Keeping to ${formatEnergy(perDay)} a day for the rest of the month stays within it.`,
		};
	}
	return {
		id: "pace",
		icon: "bolt",
		tone: "info",
		title: "On pace to stay within budget",
		body: `At this month's pace you will use about ${formatEnergy(projected)} of your ${formatEnergy(s.budgetWh)} budget.`,
	};
};

const suggestBudget = (s: UsageSummary): Insight | null => {
	const full = s.byMonth.filter((m) => m.month < s.month && m.count > 0);
	if (s.budgetWh || full.length < 2) {
		return null;
	}
	const recent = full.slice(-TREND_MONTHS);
	const typical = sum(recent, (m) => m.energyWh) / recent.length;
	return {
		id: "suggest-budget",
		icon: "bolt",
		tone: "info",
		title: "Set yourself a budget",
		body: `A typical month for you lately is about ${formatEnergy(typical)}. A budget of ${formatEnergy(typical * SUGGESTED_BUDGET_SHARE)}, a fifth less, would show you each month whether the changes are working.`,
	};
};

const trendInsight = (s: UsageSummary): Insight | null => {
	const full = s.byMonth.filter((m) => m.month < s.month);
	if (full.length < TREND_MONTHS + 1) {
		return null;
	}
	const latest = full.at(-1) as MonthRow;
	const before = full.slice(-(TREND_MONTHS + 1), -1);
	const baseline = sum(before, (m) => m.energyWh) / before.length;
	if (baseline <= 0) {
		return null;
	}
	const change = (latest.energyWh - baseline) / baseline;
	if (Math.abs(change) < TREND_THRESHOLD) {
		return null;
	}
	const up = change > 0;
	return {
		id: "trend",
		icon: "cloud",
		tone: up ? "warning" : "info",
		title: up ? "Your use is climbing" : "Your use is falling",
		body: `Your last full month used ${formatEnergy(latest.energyWh)}, ${pct(Math.abs(change))} ${up ? "more" : "less"} than the ${TREND_MONTHS} months before it averaged.`,
	};
};

/** A model whose share of energy far exceeds its share of requests. */
const outsizedModel = (s: UsageSummary): Insight | null => {
	const totalWh = sum(s.byModel, (m) => m.energyWh);
	const totalCount = sum(s.byModel, (m) => m.count);
	if (totalWh <= 0 || totalCount <= 0) {
		return null;
	}
	const perModel = new Map<
		string,
		{ count: number; energyWh: number; typed: number }
	>();
	for (const row of s.byModel) {
		if (row.model) {
			const acc = perModel.get(row.model) ?? {
				count: 0,
				energyWh: 0,
				typed: 0,
			};
			acc.energyWh += row.energyWh;
			acc.count += row.count;
			acc.typed += typedCount(row);
			perModel.set(row.model, acc);
		}
	}
	const shares = [...perModel].map(([model, m]) => ({
		model,
		energyShare: m.energyWh / totalWh,
		countShare: m.count / totalCount,
		mostlyAgents: m.typed < m.count / 2,
	}));
	shares.sort(
		(a, b) => b.energyShare - b.countShare - (a.energyShare - a.countShare)
	);
	const [top] = shares;
	if (!top || top.energyShare - top.countShare < OUTSIZED_GAP) {
		return null;
	}
	const name = modelLabel(top.model);
	return {
		id: "outsized-model",
		icon: "text-reasoning",
		tone: "info",
		title: `${name} is ${pct(top.countShare)} of your requests and ${pct(top.energyShare)} of your energy`,
		body: top.mostlyAgents
			? "Requests are not equal. Most of these are agent turns, which count the same whichever model runs them, so the lever is fewer turns."
			: "Requests are not equal. Choosing a lighter model for the everyday part of that work is the single biggest lever you have.",
	};
};

const unknownModels = (s: UsageSummary): Insight | null => {
	const text = s.byModel.filter((m) => m.kind.startsWith("text-"));
	const total = sum(text, (m) => m.count);
	const unknown = sum(
		text.filter((m) => !m.model),
		(m) => m.count
	);
	if (total === 0 || unknown / total < UNKNOWN_MODEL_SHARE) {
		return null;
	}
	return {
		id: "unknown-models",
		icon: "text-standard",
		tone: "info",
		title: "Say which model you used",
		body: `${pct(unknown / total)} of your prompts were logged without a model, so they are estimated by the kind of use alone. Picking the model when you log, or importing a ChatGPT export (which records it), sharpens both the estimate and these tips.`,
	};
};

const TONE_ORDER = { warning: 0, saving: 1, info: 2 } as const;

/** Every insight that applies, most urgent first, then by saving. */
export const buildInsights = (s: UsageSummary): Insight[] => {
	const months = activeMonths(s.byMonth);
	const { role } = roleInUse(s.role, usageMix(s.byModel));
	const candidates = [
		paceInsight(s),
		trendInsight(s),
		outsizedModel(s),
		...modelSwaps(s, months, role),
		...agentTips(s, months, role),
		...mediaTips(s, months, role),
		askOnceTip(s, months, role),
		suggestBudget(s),
		unknownModels(s),
	];
	const insights = candidates.filter((i): i is Insight => i !== null);
	insights.sort(
		(a, b) =>
			TONE_ORDER[a.tone] - TONE_ORDER[b.tone] ||
			(b.savingWh ?? 0) - (a.savingWh ?? 0)
	);
	return insights;
};

/** Total a month the "saving" insights add up to, if all were followed. */
export const potentialSavingWh = (insights: Insight[]): number =>
	sum(insights, (i) => i.savingWh ?? 0);

export interface WhatIf {
	/** Share of images and clips not generated, 0 to 1 */
	fewerMedia: number;
	/** Share of reasoning prompts moved to a standard model, 0 to 1 */
	reasoningToStandard: number;
	/** Share of standard prompts moved to a small model, 0 to 1 */
	standardToSmall: number;
}

/** Energy an average month would save under a what-if scenario. */
export const whatIfSavingWh = (s: UsageSummary, w: WhatIf): number => {
	const months = activeMonths(s.byMonth);
	const count = (kind: InteractionKind) =>
		(s.byKind.find((k) => k.kind === kind)?.count ?? 0) / months;
	const reasoning =
		count("text-reasoning") *
		w.reasoningToStandard *
		(answerWh("text-reasoning") - answerWh("text-standard"));
	const standard =
		count("text-standard") *
		w.standardToSmall *
		(answerWh("text-standard") - answerWh("text-short"));
	const media =
		(count("image") * totalWhPerUnit("image") +
			count("video") * totalWhPerUnit("video")) *
		w.fewerMedia;
	return reasoning + standard + media;
};

/** Average energy of a month with usage, in Wh. */
export const typicalMonthWh = (s: UsageSummary): number =>
	sum(s.byMonth, (m) => m.energyWh) / activeMonths(s.byMonth);

const DAYS_PER_MONTH = 365 / 12;

/**
 * A typical month as standard chat prompts a day, training share included:
 * a yardstick for how much someone uses, in the site's own unit.
 */
export const standardPromptsPerDay = (s: UsageSummary): number =>
	typicalMonthWh(s) / DAYS_PER_MONTH / totalWhPerUnit("text-standard");
