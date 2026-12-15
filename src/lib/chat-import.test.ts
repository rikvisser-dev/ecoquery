import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
	describeImport,
	describeImports,
	describeRemoved,
	importKind,
	importModel,
	toChatImport,
} from "./chat-import";
import { estimateEnergyWh, IMPORT_KIND } from "./impact";

const NOW = new Date("2026-12-15T10:00:00Z");
const IMPORTED_SUMMARY =
	/^Imported 3 responses and 1 image from 12 conversations in your ChatGPT export, 2026-10-03 to 2026-11-01\. About .+ CO₂ and .+ of water\.$/u;

const upload = (days: unknown[], provider = "chatgpt") => ({
	provider,
	fileName: "export.zip",
	conversations: 12,
	days,
});

describe("importModel", () => {
	it("tidies model names and drops ones that name no model", () => {
		expect(importModel(" GPT-4o ")).toBe("gpt-4o");
		expect(importModel("auto")).toBeNull();
		expect(importModel("")).toBeNull();
		expect(importModel(null)).toBeNull();
		expect(importModel(undefined)).toBeNull();
	});
});

describe("importKind", () => {
	it("keeps a kind the CLI sent, else goes by the model", () => {
		expect(importKind("image", null)).toBe("image");
		expect(importKind(undefined, "o3")).toBe("text-reasoning");
		expect(importKind(undefined, "gpt-4o-mini")).toBe("text-short");
		expect(importKind(undefined, null)).toBe(IMPORT_KIND);
	});
});

describe("toChatImport", () => {
	it("adds days up into monthly rows per kind and model", () => {
		const saved = toChatImport(
			upload([
				{ date: "2026-10-03", count: 2, model: "o3" },
				{ date: "2026-10-20", count: 3, model: "O3" },
				{ date: "2026-10-21", count: 4 },
				{ date: "2026-10-21", count: 1, model: "auto" },
				{ date: "2026-11-01", count: 5, kind: "image" },
			]),
			NOW
		);
		expect(saved.rows).toEqual([
			{
				date: "2026-10-01",
				kind: "text-reasoning",
				model: "o3",
				count: 5,
				energyWh: estimateEnergyWh("text-reasoning", 5),
			},
			{
				date: "2026-10-01",
				kind: IMPORT_KIND,
				model: null,
				count: 5,
				energyWh: estimateEnergyWh(IMPORT_KIND, 5),
			},
			{
				date: "2026-11-01",
				kind: "image",
				model: null,
				count: 5,
				energyWh: estimateEnergyWh("image", 5),
			},
		]);
		expect(saved).toMatchObject({
			provider: "chatgpt",
			fileName: "export.zip",
			conversations: 12,
			responses: 15,
			images: 5,
			firstDate: "2026-10-03",
			lastDate: "2026-11-01",
		});
		expect(saved.energyWh).toBeCloseTo(
			saved.rows.reduce((n, r) => n + r.energyWh, 0)
		);
		expect(saved.lowWh).toBeLessThan(saved.energyWh);
		expect(saved.highWh).toBeGreaterThan(saved.energyWh);
	});

	it("allows tomorrow, for time zones ahead of UTC, but nothing later", () => {
		expect(
			toChatImport(upload([{ date: "2026-12-16", count: 1 }]), NOW).lastDate
		).toBe("2026-12-16");
		expect(() =>
			toChatImport(upload([{ date: "2026-12-17", count: 1 }]), NOW)
		).toThrow(ZodError);
	});

	it("refuses uploads that aren't counts from an export", () => {
		const bad = [
			upload([]),
			upload([{ date: "2024-02-31", count: 1 }]),
			upload([{ date: "2024-10-27", count: 0 }]),
			upload([{ date: "2024-10-27", count: 1, kind: "telepathy" }]),
			upload([{ date: "2024-10-27", count: 1 }], "gemini"),
			{ provider: "claude", days: [{ date: "2024-10-27", count: 1 }] },
		];
		for (const raw of bad) {
			expect(() => toChatImport(raw, NOW)).toThrow(ZodError);
		}
	});
});

const LISTED = {
	provider: "chatgpt" as const,
	fileName: "export.zip",
	conversations: 12,
	responses: 4247,
	firstDate: "2024-01-03",
	lastDate: "2026-12-14",
	createdAt: new Date("2026-12-15T09:00:00Z"),
};

describe("describeImport", () => {
	const saved = toChatImport(
		upload([
			{ date: "2026-10-03", count: 3 },
			{ date: "2026-11-01", count: 1, kind: "image" },
		]),
		NOW
	);

	it("says what was counted and what it cost", () => {
		const text = describeImport({ ...saved, replaced: false }, 548);
		expect(text).toMatch(IMPORTED_SUMMARY);
	});

	it("says when it replaced an earlier import", () => {
		const text = describeImport({ ...saved, replaced: true }, 548);
		expect(text).toContain(
			"This replaces your earlier ChatGPT import: exports are cumulative, so nothing is counted twice."
		);
	});
});

describe("describeImports and describeRemoved", () => {
	it("lists imports one per line", () => {
		expect(describeImports([LISTED, { ...LISTED, provider: "claude" }])).toBe(
			[
				"ChatGPT: 4,247 uses, 2024-01-03 to 2026-12-14. Imported 2026-12-15 from export.zip.",
				"Claude: 4,247 uses, 2024-01-03 to 2026-12-14. Imported 2026-12-15 from export.zip.",
			].join("\n")
		);
	});

	it("points to the CLI when there are none", () => {
		expect(describeImports([])).toContain("ecoquery import <file>");
	});

	it("says what a removal took away", () => {
		expect(describeRemoved(LISTED)).toBe(
			"Removed your ChatGPT import: 4,247 uses, 2024-01-03 to 2026-12-14."
		);
	});
});
