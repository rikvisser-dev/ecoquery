import { describe, expect, it } from "vitest";

import { howFor } from "./advice";
import { estimateEnergyWh, INTERACTION_TYPES } from "./impact";
import type { ModelRow, ToolRow, UsageSummary } from "./insights";
import {
	buildInsights,
	standardPromptsPerDay,
	whatIfSavingWh,
} from "./insights";

const row = (
	kind: string,
	count: number,
	model: string | null = null,
	tool = "ChatGPT"
): ModelRow => ({
	kind,
	count,
	agentCount: 0,
	model,
	tool,
	energyWh: estimateEnergyWh(kind, count),
});

/** Turns an agent logged: reasoning prompts, whichever model ran them. */
const agentRow = (
	count: number,
	tool = "Claude Code",
	model = "claude-opus-4-5"
): ModelRow => ({
	...row("text-reasoning", count, model, tool),
	agentCount: count,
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
	const byTool = new Map<string, ToolRow>();
	for (const r of rows) {
		const t = byTool.get(r.tool) ?? {
			tool: r.tool,
			count: 0,
			agentCount: 0,
			energyWh: 0,
		};
		t.count += r.count;
		t.agentCount += r.agentCount;
		t.energyWh += r.energyWh;
		byTool.set(r.tool, t);
	}
	return {
		month: "2026-12",
		day: 15,
		budgetWh: null,
		role: null,
		byModel: rows,
		byKind: [...byKind.values()],
		byTool: [...byTool.values()],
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

const titleFor = (rows: ModelRow[]) =>
	buildInsights(summary(rows)).find((i) => i.id === "agent-questions")?.title;

const stepsOf = (s: UsageSummary, id: string) =>
	buildInsights(s).find((i) => i.id === id)?.steps;

describe("agent turns", () => {
	const { whPerUnit: reasoning } = INTERACTION_TYPES["text-reasoning"];
	const { whPerUnit: standard } = INTERACTION_TYPES["text-standard"];

	it("doesn't suggest a lighter model, which wouldn't change what a turn counts as", () => {
		const insights = buildInsights(summary([agentRow(200)]));
		expect(insights.map((i) => i.id)).not.toContain("swap-claude-opus-4-5");
	});

	it("counts the saving in turns a chat could have answered, and names the agent", () => {
		const insights = buildInsights(summary([agentRow(200)]));
		const tip = insights.find((i) => i.id === "agent-questions");
		expect(tip?.title).toBe(
			"Ask quick questions in a chat, not in Claude Code"
		);
		expect(tip?.savingWh).toBeCloseTo(200 * 0.1 * (reasoning - standard));
	});

	it("says what its count of turns cannot show, with the sources", () => {
		const insights = buildInsights(summary([agentRow(200)]));
		const note = insights.find((i) => i.id === "agent-sessions");
		expect(note?.savingWh).toBeUndefined();
		expect(note?.basis).toStrictEqual([
			"text-inference-simon-couch-1",
			"text-inference-climate-brink-1",
		]);
	});

	it("still suggests a swap for the prompts typed to the same model", () => {
		const mixed = { ...row("text-reasoning", 100, "o3"), agentCount: 60 };
		const swap = buildInsights(summary([mixed])).find(
			(i) => i.id === "swap-o3"
		);
		expect(swap?.savingWh).toBeCloseTo(40 * 0.5 * (reasoning - standard));
	});

	it("names two agents, and no more", () => {
		expect(titleFor([agentRow(30), agentRow(10, "Cursor", "gpt-5")])).toBe(
			"Ask quick questions in a chat, not in Claude Code and Cursor"
		);
		expect(
			titleFor([
				agentRow(30),
				agentRow(10, "Cursor", "gpt-5"),
				agentRow(5, "Codex", "gpt-5-codex"),
			])
		).toBe("Ask quick questions in a chat, not in your agents");
	});

	it("has nothing to say about agents to someone without one", () => {
		const found = ids(summary([row("text-standard", 50, "gpt-4o")]));
		expect(found).not.toContain("agent-questions");
		expect(found).not.toContain("agent-sessions");
	});
});

describe("steps for a role", () => {
	it("words them for the role the usage points to", () => {
		// Mostly agent turns: software development
		const s = summary([agentRow(200), row("text-standard", 20, "gpt-4o")]);
		expect(stepsOf(s, "ask-once")).toStrictEqual(
			howFor("ask-once", "coding").steps
		);
	});

	it("words them for the role the user chose, over what the usage says", () => {
		const s = summary([agentRow(200), row("text-standard", 20, "gpt-4o")], {
			role: "writing",
		});
		expect(stepsOf(s, "ask-once")).toStrictEqual(
			howFor("ask-once", "writing").steps
		);
		expect(stepsOf(s, "swap-gpt-4o")).toStrictEqual(
			howFor("standard", "writing").steps
		);
	});

	it("keeps the saving the same whatever the role", () => {
		const rows = [row("text-reasoning", 100, "o3"), row("video", 4, "sora")];
		const saving = (role: string | null) =>
			buildInsights(summary(rows, { role })).map((i) => i.savingWh);
		expect(saving("creative")).toStrictEqual(saving("coding"));
		expect(saving("creative")).toStrictEqual(saving(null));
	});

	it("cites the study behind a step that rests on one", () => {
		const s = summary([row("video", 4, "sora")]);
		const tip = buildInsights(s).find((i) => i.id === "video-drafts");
		expect(tip?.steps).toStrictEqual(howFor("video", "creative").steps);
		expect(tip?.basis).toStrictEqual(["video-generation-arxiv-2"]);
	});

	it("ignores a saved role it doesn't know", () => {
		const s = summary([agentRow(200)], { role: "astronaut" });
		expect(stepsOf(s, "ask-once")).toStrictEqual(
			howFor("ask-once", "coding").steps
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

	it("points to fewer turns when the outsized model is an agent's", () => {
		const s = summary([agentRow(10), row("text-standard", 90, "gpt-4o")]);
		const outsized = buildInsights(s).find((i) => i.id === "outsized-model");
		expect(outsized?.body).toContain("the lever is fewer turns");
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

const months = (energy: number[]) =>
	energy.map((energyWh, i) => ({
		month: `2026-${String(i + 7).padStart(2, "0")}`,
		count: 1,
		energyWh,
	}));

describe("trend and suggested budget", () => {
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

describe("usage as standard prompts a day", () => {
	it("turns a typical month into the site's own unit", () => {
		// 30.4 days of 20 standard prompts, in one month
		const perDay = standardPromptsPerDay(
			summary([row("text-standard", (365 / 12) * 20, "gpt-4o")])
		);
		expect(perDay).toBeCloseTo(20);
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
