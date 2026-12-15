/**
 * Personal insights for the signed-in dashboard: which models and kinds of
 * use drive someone's footprint, and which changes would save the most.
 *
 * Everything is worked out from the same coefficients as the totals
 * (impact.ts). Savings are per average month of the user's own usage, and
 * each one states its assumption ("if half of these…") in the text, because
 * nobody can know from counts alone which prompts needed the heavier model.
 */
import type { InteractionKind } from "./impact";
import { formatEnergy, INTERACTION_TYPES, totalWhPerUnit } from "./impact";
import { modelInfo, modelLabel } from "./models";
import type { MonthRow } from "./months";

export interface KindRow {
	count: number;
	energyWh: number;
	kind: string;
}

export interface ModelRow extends KindRow {
	/** Null when the usage was logged without a model */
	model: string | null;
	tool: string;
}

export interface UsageSummary {
	/** Monthly energy budget in Wh, if the user set one */
	budgetWh: number | null;
	byKind: KindRow[];
	byModel: ModelRow[];
	byMonth: MonthRow[];
	/** Day of the current month, 1 to 31 */
	day: number;
	/** Current month, YYYY-MM */
	month: string;
}

export type InsightIcon = InteractionKind | "bolt" | "cloud";

export interface Insight {
	body: string;
	icon: InsightIcon;
	id: string;
	/** Energy an average month would save, in Wh. Absent for plain facts. */
	savingWh?: number;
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
/** Suggested budget, as a share of a typical month. */
const SUGGESTED_BUDGET_SHARE = 0.8;

const pct = (share: number) => `${Math.round(share * 100)}%`;
const times = (a: number, b: number) => Math.round(a / b).toLocaleString();
const perMonth = (n: number) =>
	n < 10 ? n.toFixed(1).replace(".0", "") : Math.round(n).toLocaleString();

const daysIn = (ym: string): number => {
	const [y, m] = ym.split("-").map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

const sum = <T>(rows: T[], pick: (row: T) => number) =>
	rows.reduce((n, r) => n + pick(r), 0);

/** Months with any usage, so averages are not diluted by gaps. */
const activeMonths = (rows: MonthRow[]) =>
	Math.max(1, rows.filter((r) => r.count > 0).length);

const modelSwap = (row: ModelRow, months: number): Insight | null => {
	if (!isKind(row.kind)) {
		return null;
	}
	const generic = LIGHTER_KIND[row.kind];
	const share = MOVABLE_SHARE[row.kind];
	if (!(generic && share)) {
		return null;
	}
	const info = row.model ? modelInfo(row.model) : undefined;
	const lighter = info?.lighter ? modelInfo(info.lighter) : undefined;
	const target = lighter
		? { kind: lighter.kind, name: lighter.label }
		: generic;
	const savingWh =
		(row.count / months) * share * (answerWh(row.kind) - answerWh(target.kind));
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
		body: `${counted} You send about ${perMonth(row.count / months)} a month. If ${shareWords} of them went to ${target.name}, you would save about ${formatEnergy(savingWh)} a month. The training share each prompt carries stays the same.`,
		savingWh,
	};
};

const modelSwaps = (s: UsageSummary, months: number): Insight[] =>
	s.byModel
		.map((row) => modelSwap(row, months))
		.filter((i): i is Insight => i !== null)
		.sort((a, b) => (b.savingWh ?? 0) - (a.savingWh ?? 0))
		.slice(0, MAX_MODEL_SWAPS);

const mediaTips = (s: UsageSummary, months: number): Insight[] => {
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
		});
	}
	return out;
};

/** Follow-up corrections a clearer first prompt would avoid. */
const askOnceTip = (s: UsageSummary, months: number): Insight | null => {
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
	};
};

const paceInsight = (s: UsageSummary): Insight | null => {
	const thisMonth = s.byMonth.find((m) => m.month === s.month)?.energyWh ?? 0;
	if (!s.budgetWh || thisMonth === 0) {
		return null;
	}
	const days = daysIn(s.month);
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
	const perModel = new Map<string, { energyWh: number; count: number }>();
	for (const row of s.byModel) {
		if (row.model) {
			const acc = perModel.get(row.model) ?? { energyWh: 0, count: 0 };
			acc.energyWh += row.energyWh;
			acc.count += row.count;
			perModel.set(row.model, acc);
		}
	}
	const [top] = [...perModel]
		.map(([model, m]) => ({
			model,
			energyShare: m.energyWh / totalWh,
			countShare: m.count / totalCount,
		}))
		.sort(
			(a, b) => b.energyShare - b.countShare - (a.energyShare - a.countShare)
		);
	if (!top || top.energyShare - top.countShare < OUTSIZED_GAP) {
		return null;
	}
	const name = modelLabel(top.model);
	return {
		id: "outsized-model",
		icon: "text-reasoning",
		tone: "info",
		title: `${name} is ${pct(top.countShare)} of your requests and ${pct(top.energyShare)} of your energy`,
		body: "Requests are not equal. Choosing a lighter model for the everyday part of that work is the single biggest lever you have.",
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
	const candidates = [
		paceInsight(s),
		trendInsight(s),
		outsizedModel(s),
		...modelSwaps(s, months),
		...mediaTips(s, months),
		askOnceTip(s, months),
		suggestBudget(s),
		unknownModels(s),
	];
	return candidates
		.filter((i): i is Insight => i !== null)
		.sort(
			(a, b) =>
				TONE_ORDER[a.tone] - TONE_ORDER[b.tone] ||
				(b.savingWh ?? 0) - (a.savingWh ?? 0)
		);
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
