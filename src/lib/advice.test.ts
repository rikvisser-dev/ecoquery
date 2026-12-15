import { describe, expect, it } from "vitest";

import { record } from "../data";
import type { Advice } from "./advice";
import { howFor } from "./advice";
import { ROLE_KEYS } from "./role";

const ADVICE: Advice[] = [
	"agent-questions",
	"agent-sessions",
	"ask-once",
	"image",
	"reasoning",
	"standard",
	"video",
];

const EVERY = ADVICE.flatMap((advice) =>
	ROLE_KEYS.map((role) => [advice, role] as const)
);

describe(howFor, () => {
	it.each(EVERY)("has steps for %s as %s", (advice, role) => {
		const { steps } = howFor(advice, role);
		expect(steps.length).toBeGreaterThan(0);
		expect(new Set(steps).size).toBe(steps.length);
	});

	it.each(EVERY)(
		"cites only records in the dataset for %s as %s",
		(advice, role) => {
			for (const id of howFor(advice, role).basis ?? []) {
				expect(() => record(id)).not.toThrow();
			}
		}
	);

	it("words the same change differently for different work", () => {
		expect(howFor("ask-once", "coding").steps).not.toStrictEqual(
			howFor("ask-once", "writing").steps
		);
	});

	it("falls back on general steps where a role has none of its own", () => {
		expect(howFor("agent-sessions", "creative")).toBe(
			howFor("agent-sessions", "everyday")
		);
	});
});
