/**
 * The EcoQuery dataset: published figures on the environmental impact of AI.
 *
 * Every record is one number from one source, with the sentence it came from,
 * what the source counted, and who published it. Figures are not reconciled:
 * where sources disagree, both are kept.
 */

export const TOPICS = {
	"text-inference": "Text prompts",
	"image-generation": "Image generation",
	"video-generation": "Video generation",
	"audio-generation": "Audio generation",
	training: "Training models",
	hardware: "Hardware and e-waste",
	water: "Water",
	"electricity-demand": "Electricity demand",
	"corporate-emissions": "Company emissions",
	"fossil-buildout": "Fossil-fuel build-out",
	"grid-intensity": "Grid carbon intensity",
} as const;

export type Topic = keyof typeof TOPICS;

/**
 * Who published a figure. "vendor" means a company reporting on its own
 * products or operations, which nobody outside can audit.
 */
export const SOURCE_TYPES = {
	vendor: "Company self-report",
	"academic-peer-reviewed": "Peer-reviewed study",
	"academic-preprint": "Academic preprint",
	"academic-report": "Academic institute report",
	"government-agency": "Government agency",
	intergovernmental: "Intergovernmental body",
	"independent-analyst": "Independent analyst",
	"financial-industry": "Financial or industry analyst",
	journalism: "Journalism",
	ngo: "Non-profit",
} as const;

export type SourceType = keyof typeof SOURCE_TYPES;

export interface Datum {
	/** What the source did and did not count */
	boundary: string;
	/** Known limits and published criticism */
	caveats: string;
	high: number | null;
	id: string;
	low: number | null;
	/** What is measured, e.g. "Energy per prompt" */
	metric: string;
	/** Verbatim text from the source containing the figure */
	quote: string;
	source: {
		title: string;
		publisher: string;
		type: SourceType;
		url: string;
		/** YYYY, YYYY-MM or YYYY-MM-DD */
		published: string;
	};
	/** What it was measured on: model, company, country, scenario */
	subject: string;
	topic: Topic;
	unit: string;
	/** Central figure, or null when the source gives only a range */
	value: number | null;
	/** True when the figure was read in the source itself during compilation */
	verified: boolean;
	/** The year the figure describes (not the publication year) */
	yearOfData: number | null;
}

const num = (v: number) =>
	v.toLocaleString("en", { maximumSignificantDigits: 4 });

/**
 * The headline figure of a record. Where a source gives a central value and
 * other values too (a range, or a second case), `formatAlso` shows those.
 */
export const formatValue = (
	d: Pick<Datum, "value" | "low" | "high" | "unit">
): string => {
	if (d.value !== null) {
		return `${num(d.value)} ${d.unit}`;
	}
	if (d.low !== null && d.high !== null) {
		return `${num(d.low)} to ${num(d.high)} ${d.unit}`;
	}
	return `not stated (${d.unit})`;
};

export const formatAlso = (
	d: Pick<Datum, "value" | "low" | "high">
): string | null => {
	if (d.value === null) {
		return null;
	}
	const others = [d.low, d.high].filter(
		(v): v is number => v !== null && v !== d.value
	);
	return others.length ? others.map(num).join(" and ") : null;
};

const CSV_SPECIAL = /[",\n]/u;

const csvCell = (v: unknown) => {
	const s = v === null || v === undefined ? "" : String(v);
	return CSV_SPECIAL.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export const toCsv = (rows: Datum[]): string => {
	const header = [
		"id",
		"topic",
		"metric",
		"subject",
		"value",
		"low",
		"high",
		"unit",
		"year_of_data",
		"boundary",
		"source_title",
		"publisher",
		"source_type",
		"url",
		"published",
		"quote",
		"verified",
		"caveats",
	];
	const lines = rows.map((d) =>
		[
			d.id,
			d.topic,
			d.metric,
			d.subject,
			d.value,
			d.low,
			d.high,
			d.unit,
			d.yearOfData,
			d.boundary,
			d.source.title,
			d.source.publisher,
			d.source.type,
			d.source.url,
			d.source.published,
			d.quote,
			d.verified,
			d.caveats,
		]
			.map(csvCell)
			.join(",")
	);
	return [header.join(","), ...lines].join("\n");
};
