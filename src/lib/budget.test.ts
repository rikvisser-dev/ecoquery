import { describe, expect, it } from "vitest";

import { budgetFrom, describeBudget, isValidBudget } from "./budget";
import { estimateEnergyWh, formatEnergy } from "./impact";

/** Energy logged for one standard chat prompt, training share included */
const PROMPT_WH = estimateEnergyWh("text-standard", 1);
const EACH = `at ${formatEnergy(PROMPT_WH)} each, training share included.`;

describe(describeBudget, () => {
	it("counts a prompt as logged usage does, not by inference alone", () => {
		// A standard prompt's inference alone is 1 Wh; the budget has to cover
		// the training share that every logged prompt carries too.
		expect(PROMPT_WH).toBeGreaterThan(1);
		expect(describeBudget(200)).toBe(
			`200 Wh a month is about ${Math.round(200 / PROMPT_WH / 30)} standard chat prompts a day, ${EACH}`
		);
	});

	it("rounds to whole prompts a day, and says one prompt in the singular", () => {
		expect(describeBudget(PROMPT_WH * 30 * 12.4)).toContain(
			"about 12 standard chat prompts a day"
		);
		expect(describeBudget(PROMPT_WH * 30)).toContain(
			"about 1 standard chat prompt a day,"
		);
	});

	it("counts per month when the budget allows less than a prompt a day", () => {
		expect(describeBudget(PROMPT_WH * 15)).toContain(
			"about 15 standard chat prompts a month"
		);
		expect(describeBudget(PROMPT_WH / 2)).toContain(
			"is less than one standard chat prompt a month,"
		);
	});

	it("writes large numbers the same way everywhere", () => {
		expect(describeBudget(PROMPT_WH * 30 * 12_345)).toContain(
			"about 12,345 standard chat prompts a day"
		);
	});
});

describe(budgetFrom, () => {
	it("reads the box's text as Wh, and an empty box as no budget", () => {
		expect(budgetFrom("200")).toBe(200);
		expect(budgetFrom(" 12.5 ")).toBe(12.5);
		expect(budgetFrom("")).toBeNull();
		expect(budgetFrom("   ")).toBeNull();
		expect(budgetFrom("lots")).toBeNaN();
	});
});

describe(isValidBudget, () => {
	it("takes no budget or a positive one, and nothing else", () => {
		expect(isValidBudget(null)).toBeTruthy();
		expect(isValidBudget(200)).toBeTruthy();
		expect(isValidBudget(0)).toBeFalsy();
		expect(isValidBudget(-5)).toBeFalsy();
		expect(isValidBudget(Number.NaN)).toBeFalsy();
	});
});
