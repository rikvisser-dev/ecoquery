import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
	agentKind,
	DEFAULT_AGENT_TOOL,
	describeEntry,
	describeFootprint,
	describeKinds,
	footprintStart,
	toAgentEntry,
} from "./agent-log";
import { estimateEnergyWh, INTERACTION_TYPES } from "./impact";

const NOW = new Date("2026-12-15T10:00:00Z");
const ONE_USE_TODAY = /^Today: 1 use logged.*\n- Codex: 1 use, 14\.4 Wh$/su;

describe(agentKind, () => {
	it("keeps a kind the agent chose", () => {
		expect(agentKind("text-short", "claude-opus-4-5")).toBe("text-short");
	});

	it("counts a text model's turn as a reasoning prompt", () => {
		expect(agentKind(undefined, "gpt-4o-mini")).toBe("text-reasoning");
		expect(agentKind(undefined, "claude-opus-4-5")).toBe("text-reasoning");
		expect(agentKind(undefined, null)).toBe("text-reasoning");
	});

	it("keeps image and video models in their own kinds", () => {
		expect(agentKind(undefined, "sora")).toBe("video");
		expect(agentKind(undefined, "gpt-image")).toBe("image");
	});
});

describe(toAgentEntry, () => {
	it("fills in defaults for an empty report", () => {
		const entry = toAgentEntry({}, NOW);
		expect(entry).toMatchObject({
			count: 1,
			date: "2026-12-15",
			kind: "text-reasoning",
			model: null,
			note: null,
			tool: DEFAULT_AGENT_TOOL,
		});
		expect(entry.energyWh).toBe(estimateEnergyWh("text-reasoning", 1));
		expect(entry.lowWh).toBeLessThan(entry.energyWh);
		expect(entry.highWh).toBeGreaterThan(entry.energyWh);
	});

	it("normalises the model id and scales with count", () => {
		const entry = toAgentEntry(
			{ count: 3, model: " Claude Opus 4.5 ", tool: "Claude Code" },
			NOW
		);
		expect(entry.model).toBe("claude-opus-4-5");
		expect(entry.energyWh).toBe(estimateEnergyWh("text-reasoning", 3));
	});

	it("drops an empty note and a model that normalises to nothing", () => {
		const entry = toAgentEntry({ note: "  ", model: "!!!" }, NOW);
		expect(entry.note).toBeNull();
		expect(entry.model).toBeNull();
	});

	it.each([
		["a zero count", { count: 0 }],
		["a fractional count", { count: 1.5 }],
		["an unknown kind", { kind: "telepathy" }],
		["a date that isn't ISO", { date: "15/12/2026" }],
		["a note over 200 characters", { note: "x".repeat(201) }],
		["a body that isn't an object", "1"],
	])("rejects %s with a ZodError", (_label, input) => {
		expect(() => toAgentEntry(input, NOW)).toThrow(ZodError);
	});

	it("allows tomorrow (time zones) but not later, as a ZodError on date", () => {
		expect(toAgentEntry({ date: "2026-12-16" }, NOW).date).toBe("2026-12-16");
		const later = () => toAgentEntry({ date: "2026-12-17" }, NOW);
		expect(later).toThrow(ZodError);
		expect(later).toThrow(
			expect.objectContaining({
				issues: [
					expect.objectContaining({
						path: ["date"],
						message: "can't be in the future.",
					}),
				],
			})
		);
	});
});

describe("descriptions", () => {
	it("describes a logged entry with its range", () => {
		const text = describeEntry(
			toAgentEntry({ model: "gpt-5", tool: "Codex" }, NOW),
			400
		);
		expect(text).toContain("Logged 1 × long or reasoning prompt (gpt-5)");
		expect(text).toContain("for Codex on 2026-12-15");
		expect(text).toContain("published range");
		expect(text).toContain("CO₂");
	});

	it("describes an empty and a busy footprint", () => {
		const base = { days: 7, from: "2026-12-09", gPerKwh: 400 };
		expect(
			describeFootprint({ ...base, count: 0, energyWh: 0, byTool: [] })
		).toBe("Nothing logged since 2026-12-09.");
		const text = describeFootprint({
			...base,
			count: 1200,
			energyWh: 2500,
			byTool: [{ tool: "Claude Code", count: 1200, energyWh: 2500 }],
		});
		expect(text).toContain("1,200 uses logged, about 2.50 kWh");
		expect(text).toContain("1.00 kg CO₂");
		expect(text).toContain("- Claude Code: 1,200 uses, 2.50 kWh");
		expect(
			describeFootprint({
				...base,
				days: 1,
				count: 1,
				energyWh: 14.4,
				byTool: [{ tool: "Codex", count: 1, energyWh: 14.4 }],
			})
		).toMatch(ONE_USE_TODAY);
	});

	it("lists every kind", () => {
		const text = describeKinds();
		for (const key of Object.keys(INTERACTION_TYPES)) {
			expect(text).toContain(`- ${key}:`);
		}
	});

	it("starts a footprint so that it spans exactly `days` days", () => {
		expect(footprintStart(1, NOW)).toBe("2026-12-15");
		expect(footprintStart(30, NOW)).toBe("2026-11-16");
	});
});
