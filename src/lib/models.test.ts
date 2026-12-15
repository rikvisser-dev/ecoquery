import { describe, expect, it } from "vitest";

import { record } from "#/data";

import { INTERACTION_TYPES } from "./impact";
import {
	kindForModel,
	MODELS,
	modelInfo,
	modelLabel,
	normaliseModelId,
} from "./models";

describe(kindForModel, () => {
	it.each([
		["o3", "text-reasoning"],
		["o1-mini", "text-reasoning"],
		["o4-mini-high", "text-reasoning"],
		["gpt-5-thinking", "text-reasoning"],
		["gpt-5-t-mini", "text-reasoning"],
		["research", "text-reasoning"],
		["o1-pro", "text-reasoning"],
		["gpt-4o-mini", "text-short"],
		["gpt-4.1-nano", "text-short"],
		["claude-3-5-haiku-20241022", "text-short"],
		["gpt-4o", "text-standard"],
		["gpt-5", "text-standard"],
		["text-davinci-002-render-sha", "text-standard"],
		["something-new", "text-standard"],
	])("%s counts as %s", (slug, kind) => {
		expect(kindForModel(slug)).toBe(kind);
	});
});

describe("model ids and labels", () => {
	it("normalises export slugs", () => {
		expect(normaliseModelId(" GPT-4.1 Mini ")).toBe("gpt-4-1-mini");
	});

	it.each([
		["claude-opus-5-5[1m]", "claude-opus-5-5"],
		["claude-opus-5-5 [1m] ", "claude-opus-5-5"],
	])("drops a bracketed tag after the name: %s is %s", (raw, id) => {
		expect(normaliseModelId(raw)).toBe(id);
	});

	it.each([
		["o3", "o3"],
		["gpt-4-5", "GPT-4.5"],
		["gpt-4-1-mini", "GPT-4.1 Mini"],
		["claude-3-opus", "Claude 3 Opus"],
		["claude-opus-4-5", "Claude Opus 4.5"],
		["claude-3-5-sonnet", "Claude 3.5 Sonnet"],
	])("names known and unknown models readably: %s is %s", (id, label) => {
		expect(modelLabel(id)).toBe(label);
	});
});

describe("the catalogue", () => {
	it("cites dataset records that exist", () => {
		const cited = MODELS.flatMap((m) => (m.basis ? [m.basis] : []));
		expect(cited.length).toBeGreaterThan(0);
		for (const id of cited) {
			expect(() => record(id)).not.toThrow();
		}
	});

	it("points each model at a known, lighter alternative", () => {
		const pairs = MODELS.flatMap((m) =>
			m.lighter ? [{ model: m, lighter: modelInfo(m.lighter) }] : []
		);
		for (const { model, lighter } of pairs) {
			expect(lighter, `${model.id} → ${model.lighter}`).toBeDefined();
			expect(
				INTERACTION_TYPES[lighter?.kind ?? model.kind].whPerUnit
			).toBeLessThan(INTERACTION_TYPES[model.kind].whPerUnit);
		}
	});

	it("files every model under the kind its own name implies", () => {
		for (const m of MODELS) {
			expect(kindForModel(m.id)).toBe(m.kind);
		}
	});
});
