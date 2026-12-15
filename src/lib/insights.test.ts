import { describe, expect, it } from "vitest";

import { estimateEnergyWh, INTERACTION_TYPES } from "./impact";
import type { ModelRow, UsageSummary } from "./insights";
import { buildInsights, whatIfSavingWh } from "./insights";

const row = (
	kind: string,
	count: number,
	model: string | null = null,
	tool = "ChatGPT"
): ModelRow => ({
	kind,
	count,
	model,
	tool,
	energyWh: estimateEnergyWh(kind, count),
});

/** One month of usage, in the current month, from these rows. */
const summary = (
	rows: ModelRow[],
	extra: Partial<UsageSummary> = {}
): UsageSummary => {
	const byKind = new Map<
		string,
		{ kind: string; count: number; energyWh: number }
	>();
	for (const r of rows) {
		const k = byKind.get(r.kind) ?? { kind: r.kind, count: 0, energyWh: 0 };
		k.count += r.count;
		k.energyWh += r.energyWh;
		byKind.set(r.kind, k);
	}
	return {
		month: "2026-12",
		day: 15,
		budgetWh: null,
		byModel: rows,
		byKind: [...byKind.values()],
		byMonth: [
			{
				month: "2026-12",
				count: rows.reduce((n, r) => n + r.count, 0),
				energyWh: rows.reduce((n, r) => n + r.energyWh, 0),
			},
		],
		...extra,
	};
};

const ids = (s: UsageSummary) => buildInsights(s).map((i) => i.id);

describe("model swaps", () => {
	it("suggests the provider's lighter model and works out the saving", () => {
		const insights = buildInsights(summary([row("text-reasoning", 100, "o3")]));
		const swap = insights.find((i) => i.id === "swap-o3");
		const { whPerUnit: reasoning } = INTERACTION_TYPES["text-reasoning"];
		const { whPerUnit: standard } = INTERACTION_TYPES["text-standard"];
		expect(swap?.title).toBe("Move half of your o3 prompts to GPT-4o");
		expect(swap?.savingWh).toBeCloseTo(100 * 0.5 * (reasoning - standard));
	});

	it("falls back to a generic lighter kind when the model is unknown", () => {
		const insights = buildInsights(summary([row("text-reasoning", 10)]));
		expect(insights.find((i) => i.id === "swap-text-reasoning")?.title).toBe(
			"Move half of your long or reasoning prompts to a standard chat model"
		);
	});

	it("has nothing to suggest for small models", () => {
		expect(ids(summary([row("text-short", 50, "gpt-4o-mini")]))).not.toContain(
			"swap-gpt-4o-mini"
		);
	});
});

describe("model mix", () => {
	it("names a model whose energy far outweighs its share of requests", () => {
		const s = summary([
			row("text-reasoning", 10, "o3"),
			row("text-standard", 90, "gpt-4o"),
		]);
		const outsized = buildInsights(s).find((i) => i.id === "outsized-model");
		// o3: 10 × 14.43 Wh; GPT-4o: 90 × 3.43 Wh
		expect(outsized?.title).toBe(
			"o3 is 10% of your requests and 32% of your energy"
		);
	});

	it("asks for the model when most prompts were logged without one", () => {
		expect(ids(summary([row("text-standard", 10)]))).toContain(
			"unknown-models"
		);
		expect(ids(summary([row("text-standard", 10, "gpt-4o")]))).not.toContain(
			"unknown-models"
		);
	});
});

describe("budget pace", () => {
	it("warns before the budget runs out and puts the warning first", () => {
		// 10 standard prompts by the 15th of a 31-day month: about 71 Wh projected
		const s = summary([row("text-standard", 10, "gpt-4o")], { budgetWh: 50 });
		const [first] = buildInsights(s);
		expect(first.id).toBe("pace");
		expect(first.title).toBe("On pace to go over budget");
	});

	it("says so when the month is on track", () => {
		const s = summary([row("text-standard", 10, "gpt-4o")], { budgetWh: 1000 });
		expect(buildInsights(s).find((i) => i.id === "pace")?.title).toBe(
			"On pace to stay within budget"
		);
	});
});

describe("trend and suggested budget", () => {
	const months = (energy: number[]) =>
		energy.map((energyWh, i) => ({
			month: `2026-${String(i + 7).padStart(2, "0")}`,
			count: 1,
			energyWh,
		}));

	it("spots a month well above the ones before", () => {
		const s = summary([row("text-standard", 1)], {
			byMonth: months([100, 100, 100, 200]),
		});
		expect(buildInsights(s).find((i) => i.id === "trend")?.title).toBe(
			"Your use is climbing"
		);
	});

	it("stays quiet about a steady month and suggests a budget", () => {
		const s = summary([row("text-standard", 1)], {
			byMonth: months([100, 100, 100, 110]),
		});
		expect(ids(s)).not.toContain("trend");
		expect(ids(s)).toContain("suggest-budget");
	});
});

describe("what if", () => {
	it("adds up the savings of each change", () => {
		const s = summary([row("text-reasoning", 10), row("image", 4)]);
		const none = { reasoningToStandard: 0, standardToSmall: 0, fewerMedia: 0 };
		expect(whatIfSavingWh(s, none)).toBe(0);
		expect(whatIfSavingWh(s, { ...none, fewerMedia: 1 })).toBeCloseTo(
			4 * INTERACTION_TYPES.image.whPerUnit
		);
		expect(whatIfSavingWh(s, { ...none, reasoningToStandard: 1 })).toBeCloseTo(
			10 *
				(INTERACTION_TYPES["text-reasoning"].whPerUnit -
					INTERACTION_TYPES["text-standard"].whPerUnit)
		);
	});
});
