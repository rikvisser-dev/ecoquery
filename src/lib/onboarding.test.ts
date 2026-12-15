import { describe, expect, it } from "vitest";

import {
	agentProgress,
	nextStep,
	previousStep,
	SETUP_STEPS,
	WIZARD_STEPS,
} from "./onboarding";

describe("wizard steps", () => {
	it("ends with the summary after the numbered steps", () => {
		expect(WIZARD_STEPS).toStrictEqual([...SETUP_STEPS, "done"]);
	});

	it("goes forward one step at a time and stops at the summary", () => {
		expect(nextStep("agents")).toBe("history");
		expect(nextStep("history")).toBe("estimates");
		expect(nextStep("estimates")).toBe("done");
		expect(nextStep("done")).toBe("done");
	});

	it("goes back one step, with nothing before the first", () => {
		expect(previousStep("done")).toBe("estimates");
		expect(previousStep("history")).toBe("agents");
		expect(previousStep("agents")).toBeUndefined();
	});
});

describe(agentProgress, () => {
	it("waits until the token is used", () => {
		expect(
			agentProgress({ tokenUsed: false, usageCount: 0, usageCountAtStart: 0 })
		).toBe("waiting");
	});

	it("is connected once the token is used", () => {
		expect(
			agentProgress({ tokenUsed: true, usageCount: 0, usageCountAtStart: 0 })
		).toBe("connected");
	});

	it("is logging once usage arrives after the token was made", () => {
		expect(
			agentProgress({ tokenUsed: true, usageCount: 1, usageCountAtStart: 0 })
		).toBe("logging");
	});

	it("counts new usage before the token's use shows up", () => {
		expect(
			agentProgress({ tokenUsed: false, usageCount: 3, usageCountAtStart: 2 })
		).toBe("logging");
	});

	it("ignores usage logged before the token was made", () => {
		expect(
			agentProgress({ tokenUsed: true, usageCount: 40, usageCountAtStart: 40 })
		).toBe("connected");
	});
});
