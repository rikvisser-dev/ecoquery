import { describe, expect, it } from "vitest";

import { fillMonths, monthLabel, previousMonth } from "./months";

const row = (month: string, energyWh = 1) => ({ month, energyWh, count: 1 });

describe("fillMonths", () => {
	it("fills gaps with zero months, across a year boundary", () => {
		const out = fillMonths([row("2024-11"), row("2025-02")]);
		expect(out.map((r) => r.month)).toEqual([
			"2024-11",
			"2024-12",
			"2025-01",
			"2025-02",
		]);
		expect(out[1]).toEqual({ month: "2024-12", energyWh: 0, count: 0 });
	});

	it("extends to a later month when asked", () => {
		const out = fillMonths([row("2025-01")], "2025-03");
		expect(out.map((r) => r.month)).toEqual(["2025-01", "2025-02", "2025-03"]);
	});

	it('ignores an "until" before the data ends, and handles no data', () => {
		expect(
			fillMonths([row("2025-01"), row("2025-02")], "2024-06"),
		).toHaveLength(2);
		expect(fillMonths([])).toEqual([]);
	});
});

describe("month helpers", () => {
	it("steps back over January", () => {
		expect(previousMonth("2025-01")).toBe("2024-12");
		expect(previousMonth("2025-10")).toBe("2025-09");
	});

	it("labels months", () => {
		expect(monthLabel("2025-03")).toBe("Mar 25");
	});
});
