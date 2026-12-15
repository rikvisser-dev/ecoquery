import { describe, expect, it } from "vitest";

import {
	addDays,
	addMonths,
	clampDate,
	endOfMonth,
	endOfWeek,
	formatLongDate,
	formatShortDate,
	inRange,
	isIsoDate,
	monthGrid,
	monthTitle,
	startOfWeek,
	todayIso,
} from "./calendar";

describe("isIsoDate", () => {
	it("accepts real days and rejects the rest", () => {
		expect(isIsoDate("2024-02-29")).toBe(true);
		expect(isIsoDate("2025-02-29")).toBe(false);
		expect(isIsoDate("2025-13-01")).toBe(false);
		expect(isIsoDate("2025-1-01")).toBe(false);
		expect(isIsoDate("")).toBe(false);
	});
});

describe("todayIso", () => {
	it("uses the local calendar day, not the UTC one", () => {
		expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
		expect(todayIso(new Date(2026, 11, 31, 0, 1))).toBe("2026-12-31");
	});
});

describe("addDays and addMonths", () => {
	it("crosses month and year ends", () => {
		expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
		expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
		expect(addMonths("2025-11-15", 3)).toBe("2026-02-15");
		expect(addMonths("2025-01-15", -1)).toBe("2024-12-15");
		expect(addMonths("2025-03-10", -12)).toBe("2024-03-10");
	});

	it("keeps the day inside a shorter month", () => {
		expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
		expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
		expect(addMonths("2025-03-31", -1)).toBe("2025-02-28");
	});

	it("stays on the same day across a daylight-saving change", () => {
		expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
		expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
		expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
	});
});

describe("weeks", () => {
	it("run Monday to Sunday", () => {
		// 17 Dec 2026 is a Thursday
		expect(startOfWeek("2026-12-17")).toBe("2026-12-14");
		expect(endOfWeek("2026-12-17")).toBe("2026-12-20");
		expect(startOfWeek("2026-12-14")).toBe("2026-12-14");
		expect(endOfWeek("2026-12-20")).toBe("2026-12-20");
	});
});

describe("monthGrid", () => {
	it("is always six full weeks starting on a Monday", () => {
		// February 2027 starts on a Monday and fills exactly four weeks
		for (const month of ["2026-12-15", "2027-02-01", "2026-03-31"]) {
			const grid = monthGrid(month);
			expect(grid).toHaveLength(6);
			for (const week of grid) {
				expect(week).toHaveLength(7);
				expect(startOfWeek(week[0])).toBe(week[0]);
			}
		}
	});

	it("covers the whole month", () => {
		const days = monthGrid("2026-03-10").flat();
		expect(days[0]).toBe("2026-02-23");
		expect(days).toContain("2026-03-01");
		expect(days).toContain(endOfMonth("2026-03-10"));
		expect(days.at(-1)).toBe("2026-04-05");
	});
});

describe("ranges", () => {
	it("clamps to whichever bounds are set", () => {
		expect(clampDate("2026-12-20", undefined, "2026-12-15")).toBe("2026-12-15");
		expect(clampDate("2026-01-01", "2026-02-01")).toBe("2026-02-01");
		expect(clampDate("2026-06-01")).toBe("2026-06-01");
		expect(inRange("2026-12-15", undefined, "2026-12-15")).toBe(true);
		expect(inRange("2026-12-16", undefined, "2026-12-15")).toBe(false);
	});
});

describe("formatting", () => {
	it("spells dates out the same way on server and client", () => {
		expect(monthTitle("2026-12-01")).toBe("December 2026");
		expect(formatShortDate("2026-12-15")).toBe("Tue 15 Dec 2026");
		expect(formatLongDate("2026-12-15")).toBe("Tuesday 15 December 2026");
	});
});
