import { describe, expect, it } from "vitest";

import type { Datum } from "#/data/schema";
import {
	countBySource,
	countByTopic,
	filterIgnoringTopic,
	searchWords,
} from "#/lib/dataset-filter";

const datum = (overrides: Partial<Datum> & { id: string }): Datum => ({
	boundary: "GPU energy only",
	caveats: "",
	high: null,
	low: null,
	metric: "Energy per prompt",
	quote: "A median prompt uses 0.24 Wh.",
	source: {
		published: "2025-08",
		publisher: "Google",
		title: "Measuring the environmental impact of AI inference",
		type: "vendor",
		url: "https://example.com/google",
	},
	subject: "Gemini Apps, median text prompt",
	topic: "text-inference",
	unit: "Wh",
	value: 0.24,
	verified: true,
	yearOfData: 2025,
	...overrides,
});

const GOOGLE = datum({ id: "google" });
const STUDY = datum({
	id: "study",
	metric: "Water per image",
	quote: "Generating one image consumes énergie and water.",
	source: {
		published: "2024-01",
		publisher: "Luccioni et al.",
		title: "Power Hungry Processing",
		type: "academic-peer-reviewed",
		url: "https://example.com/study",
	},
	subject: "Stable Diffusion XL",
	topic: "image-generation",
});
const DATA = [GOOGLE, STUDY];

const ids = (data: Datum[]) => data.map((d) => d.id);
const find = (query: string) =>
	ids(filterIgnoringTopic(DATA, { hideVendor: false, query }));

describe(searchWords, () => {
	it("splits on spaces, lower-cases and drops accents", () => {
		expect(searchWords("  Énergie   GEMINI ")).toStrictEqual([
			"energie",
			"gemini",
		]);
	});

	it("is empty when nothing was typed", () => {
		expect(searchWords("   ")).toStrictEqual([]);
	});
});

describe(filterIgnoringTopic, () => {
	it("keeps everything for an empty search", () => {
		expect(
			ids(filterIgnoringTopic(DATA, { hideVendor: false, query: "" }))
		).toStrictEqual(["google", "study"]);
	});

	it("finds a record by its subject, publisher or quote", () => {
		expect(find("gemini")).toStrictEqual(["google"]);
		expect(find("luccioni")).toStrictEqual(["study"]);
		expect(find("median prompt")).toStrictEqual(["google"]);
	});

	it("needs every word, in any order", () => {
		expect(find("water diffusion")).toStrictEqual(["study"]);
		expect(find("water gemini")).toStrictEqual([]);
	});

	it("matches accented text without the accent", () => {
		expect(
			ids(filterIgnoringTopic(DATA, { hideVendor: false, query: "energie" }))
		).toStrictEqual(["study"]);
	});

	it("finds records by the kind of publisher, as the page names it", () => {
		expect(
			ids(
				filterIgnoringTopic(DATA, { hideVendor: false, query: "self-report" })
			)
		).toStrictEqual(["google"]);
	});

	it("leaves out company self-reports when asked", () => {
		expect(
			ids(filterIgnoringTopic(DATA, { hideVendor: true, query: "" }))
		).toStrictEqual(["study"]);
	});
});

describe("counts", () => {
	it("counts records per topic", () => {
		expect(countByTopic([GOOGLE, GOOGLE, STUDY])).toStrictEqual(
			new Map([
				["text-inference", 2],
				["image-generation", 1],
			])
		);
	});

	it("counts records per kind of publisher, most first", () => {
		expect(countBySource([STUDY, GOOGLE, GOOGLE])).toStrictEqual([
			["vendor", 2],
			["academic-peer-reviewed", 1],
		]);
	});
});
