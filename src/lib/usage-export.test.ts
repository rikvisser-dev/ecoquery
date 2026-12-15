import { describe, expect, it } from "vitest";

import type { ExportedEntry, UsageExport } from "./usage-export";
import {
	describeExport,
	exportQuerySchema,
	exportToolSchema,
	formatExport,
	newestEntries,
	usageCsv,
} from "./usage-export";

const NEWEST_ONE = /^The newest 1 entry, 2026-03-01 to 2026-03-01\./u;

const entry = (date: string, extra: Partial<ExportedEntry> = {}) => ({
	date,
	source: "agent",
	tool: "Claude Code",
	kind: "text-reasoning",
	model: "claude-opus-4-5",
	count: 3,
	energyWh: 43.2,
	note: null,
	...extra,
});

const exported = (
	entries: ExportedEntry[],
	truncated = false
): UsageExport => ({
	entries,
	imports: [],
	settings: { grid: "usDataCentres", monthlyBudgetWh: null, role: null },
	truncated,
});

describe("export queries", () => {
	it("give JSON from the API and CSV to agents by default", () => {
		expect(exportQuerySchema.parse({})).toStrictEqual({ format: "json" });
		expect(exportToolSchema.parse({})).toStrictEqual({ format: "csv" });
	});

	it("refuse dates that aren't days or are out of order", () => {
		expect(
			exportQuerySchema.safeParse({ from: "2026-1-1" }).success
		).toBeFalsy();
		expect(
			exportQuerySchema.safeParse({ from: "2026-02-01", to: "2026-01-31" })
				.success
		).toBeFalsy();
		expect(
			exportQuerySchema.parse({ from: "2026-01-01", to: "2026-01-01" })
		).toStrictEqual({ format: "json", from: "2026-01-01", to: "2026-01-01" });
	});
});

describe(usageCsv, () => {
	it("writes a header and one escaped row per entry", () => {
		expect(
			usageCsv([
				entry("2026-12-01"),
				entry("2026-12-02", {
					tool: "My agent, v2",
					model: null,
					note: 'said "hi"\nthen left',
				}),
			])
		).toBe(
			[
				"date,source,tool,kind,model,count,energy_wh,note",
				"2026-12-01,agent,Claude Code,text-reasoning,claude-opus-4-5,3,43.2,",
				'2026-12-02,agent,"My agent, v2",text-reasoning,,3,43.2,"said ""hi""\nthen left"',
				"",
			].join("\n")
		);
	});
});

describe(formatExport, () => {
	it("keeps the JSON to entries, imports and settings", () => {
		expect(
			JSON.parse(formatExport(exported([entry("2026-12-01")]), "json"))
		).toStrictEqual({
			entries: [entry("2026-12-01")],
			imports: [],
			settings: { grid: "usDataCentres", monthlyBudgetWh: null, role: null },
		});
	});
});

const days = (...dates: string[]) => dates.map((date) => ({ date }));

describe(newestEntries, () => {
	it("returns everything oldest first when it fits", () => {
		expect(newestEntries(days("2026-03-03", "2026-03-01"), 5)).toStrictEqual({
			entries: days("2026-03-01", "2026-03-03"),
			truncated: false,
		});
	});

	it("leaves out a day the limit cuts through", () => {
		const newestFirst = days("2026-03-03", "2026-03-02", "2026-03-02");
		expect(newestEntries(newestFirst, 2)).toStrictEqual({
			entries: days("2026-03-03"),
			truncated: true,
		});
	});

	it("keeps whole days that end at the limit", () => {
		const newestFirst = days("2026-03-03", "2026-03-02", "2026-03-01");
		expect(newestEntries(newestFirst, 2)).toStrictEqual({
			entries: days("2026-03-02", "2026-03-03"),
			truncated: true,
		});
	});

	it("keeps a cut day when it is the only one", () => {
		const newestFirst = days("2026-03-03", "2026-03-03", "2026-03-03");
		expect(newestEntries(newestFirst, 2)).toStrictEqual({
			entries: days("2026-03-03", "2026-03-03"),
			truncated: true,
		});
	});
});

describe(describeExport, () => {
	it("says what the export holds", () => {
		expect(describeExport(exported([]))).toBe("No usage stored in that range.");
		expect(
			describeExport(exported([entry("2026-03-02"), entry("2026-03-09")]))
		).toBe(
			"2 entries, 2026-03-02 to 2026-03-09. Energy is in Wh, from the current estimates."
		);
	});

	it("says how to get the entries a limit left out", () => {
		const text = describeExport(exported([entry("2026-03-01")], true));
		expect(text).toMatch(NEWEST_ONE);
		expect(text).toContain("with to set to 2026-02-28");
		expect(text).toContain("`ecoquery export`");
	});
});
