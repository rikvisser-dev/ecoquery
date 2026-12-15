import { describe, expect, it } from "vitest";

import {
	daysInMonth,
	fillMonths,
	monthName,
	monthTick,
	previousMonth,
} from "./months";

const row = (month: string, energyWh = 1) => ({ month, energyWh, count: 1 });

describe(fillMonths, () => {
	it("fills gaps with zero months, across a year boundary", () => {
		const out = fillMonths([row("2024-11"), row("2025-02")]);
		expect(out.map((r) => r.month)).toStrictEqual([
			"2024-11",
			"2024-12",
			"2025-01",
			"2025-02",
		]);
		expect(out[1]).toStrictEqual({ month: "2024-12", energyWh: 0, count: 0 });
	});

	it("extends to a later month when asked", () => {
		const out = fillMonths([row("2025-01")], "2025-03");
		expect(out.map((r) => r.month)).toStrictEqual([
			"2025-01",
			"2025-02",
			"2025-03",
		]);
	});

	it('ignores an "until" before the data ends, and handles no data', () => {
		expect(
			fillMonths([row("2025-01"), row("2025-02")], "2024-06")
		).toHaveLength(2);
		expect(fillMonths([])).toStrictEqual([]);
	});
});

describe("month helpers", () => {
	it("steps back over January", () => {
		expect(previousMonth("2025-01")).toBe("2024-12");
		expect(previousMonth("2025-10")).toBe("2025-09");
	});
});

describe("month names, axis ticks and lengths", () => {
	it("spells out the month and year", () => {
		expect(monthName("2026-03")).toBe("March 2026");
		expect(monthName("2025-12")).toBe("December 2025");
	});

	it("ticks months by name, and January by its year", () => {
		expect(monthTick("2026-03")).toBe("Mar");
		expect(monthTick("2026-12")).toBe("Dec");
		expect(monthTick("2027-01")).toBe("2027");
	});

	it("counts the days in a month, leap years included", () => {
		expect(daysInMonth("2026-12")).toBe(31);
		expect(daysInMonth("2026-04")).toBe(30);
		expect(daysInMonth("2026-02")).toBe(28);
		expect(daysInMonth("2028-02")).toBe(29);
	});
});
