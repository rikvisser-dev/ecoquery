import { describe, expect, it } from "vitest";

import { DATASET, DATASET_COMPILED } from "./index";
import { formatValue, SOURCE_TYPES, TOPICS, toCsv } from "./schema";

const HTTPS_URL = /^https:\/\//u;
const PUBLISHED_DATE = /^\d{4}(?:-\d{2}){0,2}$/u;
const ID_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const DOUBLE_SPACE = / {2}/u;
const YEAR_MONTH_LENGTH = "YYYY-MM".length;
const EARLIEST_YEAR_OF_DATA = 2000;
const LATEST_YEAR_OF_DATA = 2060;
const ENTRIES = DATASET.map((d) => [d.id, d] as const);

describe("dataset integrity", () => {
	it("has unique ids", () => {
		const ids = DATASET.map((d) => d.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it.each(ENTRIES)("%s has a known topic and source type", (_id, d) => {
		expect(TOPICS).toHaveProperty(d.topic);
		expect(SOURCE_TYPES).toHaveProperty(d.source.type);
	});

	it.each(ENTRIES)("%s says what it measures", (_id, d) => {
		expect(d.metric.length).toBeGreaterThan(3);
		expect(d.subject.length).toBeGreaterThan(1);
		expect(d.unit.length).toBeGreaterThan(0);
		expect(d.boundary.length).toBeGreaterThan(10);
		expect(d.quote.length).toBeGreaterThan(10);
	});

	it.each(ENTRIES)("%s has a figure, or a range in order", (_id, d) => {
		// A figure, or both ends of a range
		expect(
			d.value !== null || (d.low !== null && d.high !== null)
		).toBeTruthy();
		// A missing end of the range always passes
		expect(d.low ?? Number.NEGATIVE_INFINITY).toBeLessThanOrEqual(
			d.high ?? Number.POSITIVE_INFINITY
		);
	});

	it.each(ENTRIES)("%s cites a dated source", (_id, d) => {
		expect(d.source.url).toMatch(HTTPS_URL);
		expect(d.source.published).toMatch(PUBLISHED_DATE);
		expect(d.source.title.length).toBeGreaterThan(3);
		expect(d.verified).toBeTypeOf("boolean");
	});

	it.each(ENTRIES)("%s has an id that starts with its topic", (id, d) => {
		expect(id).toMatch(ID_SLUG);
		expect(id.startsWith(`${d.topic}-`)).toBeTruthy();
	});

	it.each(ENTRIES)("%s is dated no later than the compilation", (_id, d) => {
		// A bare year sorts before any month of that year, so it passes
		expect(
			d.source.published.slice(0, YEAR_MONTH_LENGTH) <= DATASET_COMPILED
		).toBeTruthy();
		expect(d.yearOfData ?? EARLIEST_YEAR_OF_DATA).toBeGreaterThanOrEqual(
			EARLIEST_YEAR_OF_DATA
		);
		expect(d.yearOfData ?? EARLIEST_YEAR_OF_DATA).toBeLessThanOrEqual(
			LATEST_YEAR_OF_DATA
		);
	});

	it.each(ENTRIES)("%s has no stray spaces in its text", (_id, d) => {
		for (const text of [
			d.metric,
			d.subject,
			d.unit,
			d.boundary,
			d.quote,
			d.caveats,
			d.source.title,
			d.source.publisher,
		]) {
			expect(text).toBe(text.trim());
			expect(text).not.toMatch(DOUBLE_SPACE);
		}
	});

	it("says why a record was not checked at its source", () => {
		for (const d of DATASET.filter((row) => !row.verified)) {
			expect(d.caveats.length).toBeGreaterThan(10);
		}
	});
});

describe("balance", () => {
	it("is not dominated by company self-reports", () => {
		if (DATASET.length === 0) {
			return;
		}
		const vendor = DATASET.filter((d) => d.source.type === "vendor").length;
		expect(vendor / DATASET.length).toBeLessThan(0.35);
	});

	it("gives every per-use topic at least one independent figure", () => {
		for (const topic of [
			"text-inference",
			"image-generation",
			"water",
		] as const) {
			const rows = DATASET.filter((d) => d.topic === topic);
			if (rows.length === 0) {
				continue;
			}
			expect(rows.some((d) => d.source.type !== "vendor")).toBeTruthy();
		}
	});
});

describe("formatting", () => {
	it("shows a value, or a range when there is no central figure", () => {
		expect(
			formatValue({ value: 0.24, low: null, high: null, unit: "Wh" })
		).toBe("0.24 Wh");
		expect(formatValue({ value: null, low: 85, high: 134, unit: "TWh" })).toBe(
			"85 to 134 TWh"
		);
	});

	it("escapes commas and quotes in CSV", () => {
		const csv = toCsv([
			{
				id: "x",
				topic: "water",
				metric: "m",
				subject: "s",
				value: 1,
				low: null,
				high: null,
				unit: "L",
				yearOfData: 2024,
				boundary: "a, b",
				quote: 'he said "hi"',
				verified: true,
				caveats: "",
				source: {
					title: "t",
					publisher: "p",
					type: "ngo",
					url: "https://example.org",
					published: "2024",
				},
			},
		]);
		expect(csv.split("\n")[1]).toContain('"a, b"');
		expect(csv.split("\n")[1]).toContain('"he said ""hi"""');
	});
});
