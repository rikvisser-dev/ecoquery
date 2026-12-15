import { describe, expect, it } from "vitest";

import { estimateEnergyWh } from "./impact";
import type { MixRow } from "./role";
import {
	guessRole,
	isRole,
	mixParts,
	ROLE_KEYS,
	roleInUse,
	usageMix,
} from "./role";

const row = (kind: string, count: number, agentCount = 0): MixRow => ({
	kind,
	count,
	agentCount,
	energyWh: estimateEnergyWh(kind, count),
});

const roleOf = (rows: MixRow[]) => guessRole(usageMix(rows))?.role;

describe(usageMix, () => {
	it("splits a kind between agents and chat by their counts", () => {
		const mix = usageMix([row("text-reasoning", 100, 25)]);
		expect(mix.agents).toBeCloseTo(0.25);
		expect(mix.reasoning).toBeCloseTo(0.75);
		expect(mix.chat + mix.media).toBe(0);
	});

	it("counts images and video as media whoever logged them", () => {
		const mix = usageMix([row("image", 10, 10), row("video", 1)]);
		expect(mix.media).toBe(1);
		expect(mix.agents).toBe(0);
	});

	it("adds up to one, and to nothing without usage", () => {
		const mix = usageMix([
			row("text-short", 40),
			row("text-standard", 30),
			row("text-reasoning", 20, 5),
			row("image", 3),
		]);
		expect(mix.agents + mix.chat + mix.media + mix.reasoning).toBeCloseTo(1);
		expect(usageMix([])).toStrictEqual({
			agents: 0,
			chat: 0,
			media: 0,
			reasoning: 0,
		});
	});
});

describe(guessRole, () => {
	it("follows the largest part of the energy", () => {
		expect(
			roleOf([row("text-reasoning", 50, 50), row("text-standard", 50)])
		).toBe("coding");
		expect(roleOf([row("video", 1), row("text-standard", 50)])).toBe(
			"creative"
		);
		expect(roleOf([row("text-reasoning", 30), row("text-standard", 50)])).toBe(
			"research"
		);
		expect(roleOf([row("text-standard", 50), row("text-short", 100)])).toBe(
			"everyday"
		);
	});

	it("says what it went by", () => {
		const guess = guessRole(usageMix([row("text-reasoning", 10, 10)]));
		expect(guess).toStrictEqual({
			role: "coding",
			share: 1,
			what: "agent turns",
		});
	});

	it("has no guess without usage", () => {
		expect(guessRole(usageMix([]))).toBeNull();
	});
});

describe(roleInUse, () => {
	const agents = usageMix([row("text-reasoning", 10, 10)]);

	it("takes the user's choice over their usage", () => {
		expect(roleInUse("writing", agents)).toStrictEqual({
			role: "writing",
			guess: null,
		});
	});

	it("falls back on the usage, then on everyday questions", () => {
		expect(roleInUse(null, agents).role).toBe("coding");
		expect(roleInUse("astronaut", agents).role).toBe("coding");
		expect(roleInUse(null, usageMix([]))).toStrictEqual({
			role: "everyday",
			guess: null,
		});
	});
});

describe(mixParts, () => {
	it("lists the parts in use, largest first", () => {
		const parts = mixParts(
			usageMix([row("text-standard", 10), row("text-reasoning", 10, 10)])
		);
		expect(parts.map((p) => p.what)).toStrictEqual([
			"agent turns",
			"short and standard chat prompts",
		]);
	});
});

describe(isRole, () => {
	it("knows its own keys only", () => {
		expect(ROLE_KEYS.every(isRole)).toBeTruthy();
		expect(isRole("toString")).toBeFalsy();
	});
});
