/**
 * Impact estimation model.
 *
 * Every number the site shows is computed here, and every coefficient here
 * points at records in the dataset (src/data/ai-impact.json) through `basis`.
 * Published figures disagree by an order of magnitude or more, so each
 * coefficient is a central figure with a low and a high, and the site shows
 * the range wherever it shows a total.
 *
 * What the central figures do not include is listed in EXCLUDED below.
 */

export type InteractionKind = keyof typeof INTERACTION_TYPES;

export const INTERACTION_TYPES = {
	"text-short": {
		label: "Short text prompt",
		description: 'Quick question or rewrite with a small or "mini" model',
		unit: "prompt",
		whPerUnit: 0.1,
		lowWh: 0.03,
		highWh: 0.2,
		rationale:
			"Small open models measure 0.03 to 0.05 Wh per short answer; a small commercial model is estimated at 0.2 Wh.",
		basis: [
			"text-inference-mit-technology-review-2",
			"text-inference-jegham-et-al-arxiv-2505-6",
			"text-inference-luccioni-jernite-strubel-1",
		],
	},
	"text-standard": {
		label: "Standard chat prompt",
		description: "A typical short exchange with a frontier chat model",
		unit: "prompt",
		whPerUnit: 0.3,
		lowWh: 0.16,
		highWh: 1,
		rationale:
			"Company medians (0.24 and 0.33 Wh) and independent estimates (0.3 to 0.42 Wh) agree for a typical short answer. This is a median: OpenAI's average query uses 2.9 Wh, because long tasks dominate.",
		basis: [
			"text-inference-openai-1",
			"text-inference-google-1",
			"text-inference-epoch-ai-1",
			"text-inference-oviedo-et-al-arxiv-2509-1",
			"text-inference-jegham-et-al-arxiv-2505-1",
			"text-inference-jegham-et-al-arxiv-2505-5",
			"text-inference-abderaouf-bahi-arxiv-261-1",
		],
	},
	"text-reasoning": {
		label: "Long or reasoning prompt",
		description:
			'Long documents, "thinking" modes, coding agents or deep research steps',
		unit: "prompt",
		whPerUnit: 4,
		lowWh: 2,
		highWh: 30,
		rationale:
			"Modelled medians are 3.9 and 4.7 Wh; OpenAI's 90th-percentile query is 2.7 Wh. Reasoning models on long prompts are estimated at 12 to 29 Wh.",
		basis: [
			"text-inference-oviedo-et-al-arxiv-2509-2",
			"text-inference-abderaouf-bahi-arxiv-261-2",
			"text-inference-openai-2",
			"text-inference-openai-3",
			"text-inference-jegham-et-al-arxiv-2505-3",
			"text-inference-jegham-et-al-arxiv-2505-4",
			"text-inference-epoch-ai-2",
		],
	},
	image: {
		label: "Image generation",
		description: "One generated image",
		unit: "image",
		whPerUnit: 1.5,
		lowWh: 0.3,
		highWh: 11.5,
		rationale:
			"Measured open models: a median of 1.35 Wh and a mean of 2.9 Wh across models, 0.6 to 1.2 Wh for one recent model with overhead, 11.5 Wh for the least efficient. Commercial tools publish nothing.",
		basis: [
			"image-generation-acm-facct-2024-2",
			"image-generation-acm-facct-2024-1",
			"image-generation-acm-facct-2024-3",
			"image-generation-mit-technology-review-2",
			"image-generation-mit-technology-review-1",
		],
	},
	video: {
		label: "Video generation",
		description: "One short generated clip, 5 to 12 seconds",
		unit: "clip",
		whPerUnit: 120,
		lowWh: 20,
		highWh: 1300,
		rationale:
			"The least settled figure. Estimates for commercial tools run from about 30 Wh to over 400 Wh for the same 8-second clip, and 1,300 Wh for a longer HD one. Two measurements of the same open model differ 37-fold.",
		basis: [
			"video-generation-abderaouf-bahi-arxiv-261-1",
			"video-generation-arxiv-6",
			"video-generation-arxiv-4",
			"video-generation-arxiv-5",
			"video-generation-arxiv-3",
			"video-generation-arxiv-2",
			"video-generation-mit-technology-review-2",
		],
	},
} as const satisfies Record<
	string,
	{
		label: string;
		description: string;
		unit: string;
		whPerUnit: number;
		lowWh: number;
		highWh: number;
		rationale: string;
		basis: readonly string[];
	}
>;

/**
 * The average query, as opposed to the typical (median) one. OpenAI's mean
 * across ChatGPT and Codex in July 2026: text, image and audio requests,
 * including the long coding and agent tasks that use most of the energy.
 * This is the figure to multiply by when estimating what people actually use.
 */
export const AVERAGE_QUERY = {
	label: "Average query",
	whPerUnit: 2.9,
	basis: "text-inference-openai-3",
} as const;

/** Kind used for every response found in an imported chat export. */
export const IMPORT_KIND: InteractionKind = "text-standard";

/**
 * Grid carbon intensity, gCO2e per kWh: the 2025 world average (Ember).
 * Location-based: no credit for a company's renewable-energy certificates.
 */
export const GRID_G_CO2_PER_KWH = 458;

/**
 * Carbon assumptions a user can pick. What matters is the grid feeding the
 * data centre, not where the user lives, so these are scenarios rather than
 * "your country". All are 2025 averages from Ember.
 */
export const GRIDS = {
	world: {
		label: "World average",
		note: "The default. The global electricity mix in 2025.",
		gPerKwh: GRID_G_CO2_PER_KWH,
		basis: "grid-intensity-ember-1",
	},
	us: {
		label: "United States average",
		note: "Where about 45% of data-centre electricity is used.",
		gPerKwh: 384,
		basis: "grid-intensity-ember-2",
	},
	eu: {
		label: "European Union average",
		note: "A cleaner mix with more wind, solar and nuclear.",
		gPerKwh: 210,
		basis: "grid-intensity-ember-3",
	},
	clean: {
		label: "Low-carbon grid",
		note: "France, mostly nuclear and hydro.",
		gPerKwh: 41,
		basis: "grid-intensity-our-world-in-data-citing-1",
	},
	coal: {
		label: "Coal-heavy grid",
		note: "India. About 30% of data-centre electricity worldwide comes from coal.",
		gPerKwh: 670,
		basis: "grid-intensity-ember-4",
	},
} as const;

export type GridKey = keyof typeof GRIDS;

export function gridIntensity(grid: string | null | undefined): number {
	return GRIDS[grid as GridKey]?.gPerKwh ?? GRID_G_CO2_PER_KWH;
}

/**
 * Water consumed per kWh, in litres, in two parts.
 *
 * On-site: cooling at the data centre. The US average (LBNL). Companies
 * report 0.19 to 1.15, on bases that are not comparable.
 *
 * Electricity: water consumed generating the power. A US figure its authors
 * call conservative (Li et al.); other sources give 2.18 to 4.52. Company
 * per-prompt figures leave this part out, though it is the larger one.
 */
export const WATER = {
	onsiteLPerKwh: 0.36,
	onsiteRange: [0.19, 1.15],
	onsiteBasis: "water-lawrence-berkeley-nation-4",
	electricityLPerKwh: 3.14,
	electricityRange: [2.18, 4.52],
	electricityBasis: "water-arxiv-5",
} as const;

export interface Impact {
	energyWh: number;
	co2g: number;
	/** On-site cooling plus electricity generation */
	waterMl: number;
	/** The on-site cooling part of waterMl */
	waterOnsiteMl: number;
}

function typeOf(kind: string) {
	const type = INTERACTION_TYPES[kind as InteractionKind];
	if (!type) throw new Error(`Unknown interaction kind: ${kind}`);
	return type;
}

export function estimateEnergyWh(kind: string, count: number): number {
	return typeOf(kind).whPerUnit * count;
}

/** Low and high energy for the same usage, from the published spread. */
export function energyRangeWh(
	kind: string,
	count: number,
): { lowWh: number; highWh: number } {
	const type = typeOf(kind);
	return { lowWh: type.lowWh * count, highWh: type.highWh * count };
}

export function impactFromEnergy(
	energyWh: number,
	gPerKwh: number = GRID_G_CO2_PER_KWH,
): Impact {
	const kwh = energyWh / 1000;
	const waterOnsiteMl = kwh * WATER.onsiteLPerKwh * 1000;
	return {
		energyWh,
		co2g: kwh * gPerKwh,
		waterMl: waterOnsiteMl + kwh * WATER.electricityLPerKwh * 1000,
		waterOnsiteMl,
	};
}

/**
 * What the figures above leave out. Shown on the site so the totals are not
 * mistaken for the whole footprint.
 */
export const EXCLUDED = [
	{
		title: "Training the model",
		figure: "2.43 Wh",
		text: "per query is what OpenAI attributes to pretraining one recent flagship model, spread over the queries served so far. That is seven times its 0.33 Wh median for answering one.",
		basis: "text-inference-openai-6",
	},
	{
		title: "Making the hardware",
		figure: "≈ 10%",
		text: "of an AI chip's lifetime emissions come from making it rather than running it, by Google's count for its own chips, and about half where the electricity is clean. An independent study of one model's training put manufacturing at 22%.",
		basis: "hardware-arxiv-2502-01671-1",
	},
	{
		title: "The typical query is not the average",
		figure: "9×",
		text: "is the gap between OpenAI's median query (0.33 Wh) and its mean (2.9 Wh). A tenth of queries, mostly long coding and agent tasks, use most of the energy.",
		basis: "text-inference-openai-3",
	},
	{
		title: "Company carbon figures",
		figure: "6,146 t",
		text: "is what Meta reported for its data centres' electricity in 2025 after renewable-energy certificates. Counted on the grids they actually draw from, it was 7.75 million tonnes. This site counts the grid.",
		basis: "corporate-emissions-meta-2",
	},
] as const;

/** Everyday comparisons, so totals mean something. */
export const EQUIVALENTS = {
	/** 10 W LED bulb */
	ledBulbHoursPerWh: 1 / 10,
	/** Full smartphone charge, about 15 Wh */
	phoneChargesPerWh: 1 / 15,
	/** Average petrol car, about 170 gCO2e per km */
	carKmPerGCo2: 1 / 170,
	/** Heating 1 L of water from 20 °C to boiling, with kettle losses: about 110 Wh */
	kettleLitreWh: 110,
};

export function formatEnergy(wh: number): string {
	if (wh >= 1_000_000) return `${(wh / 1_000_000).toFixed(2)} MWh`;
	if (wh >= 1000) return `${(wh / 1000).toFixed(2)} kWh`;
	if (wh >= 10) return `${wh.toFixed(0)} Wh`;
	return `${wh.toFixed(2)} Wh`;
}

export function formatCo2(g: number): string {
	if (g >= 1_000_000) return `${(g / 1_000_000).toFixed(2)} t CO₂e`;
	if (g >= 1000) return `${(g / 1000).toFixed(2)} kg CO₂e`;
	if (g >= 10) return `${g.toFixed(0)} g CO₂e`;
	return `${g.toFixed(2)} g CO₂e`;
}

/** Carbon always in kilograms, e.g. "0.742 kg". Takes grams. */
export function formatKg(g: number): string {
	const kg = g / 1000;
	if (kg === 0) return "0 kg";
	const decimals =
		kg >= 100 ? 0 : kg >= 10 ? 1 : kg >= 1 ? 2 : kg >= 0.1 ? 3 : 4;
	return `${kg.toFixed(decimals)} kg`;
}

/** Carbon always in kilograms with the unit spelled out, e.g. "0.742 kg CO₂e". */
export function formatKgCo2(g: number): string {
	return `${formatKg(g)} CO₂e`;
}

export function formatWater(ml: number): string {
	if (ml >= 1000) return `${(ml / 1000).toFixed(2)} L`;
	if (ml >= 10) return `${ml.toFixed(0)} mL`;
	return `${ml.toFixed(1)} mL`;
}

/** One-line everyday comparison for an amount of energy. */
export function comparison(
	energyWh: number,
	gPerKwh: number = GRID_G_CO2_PER_KWH,
): string {
	const ledHours = energyWh * EQUIVALENTS.ledBulbHoursPerWh;
	if (ledHours < 1) {
		return `About ${Math.max(1, Math.round(ledHours * 60))} minutes of a 10 W LED bulb.`;
	}
	if (ledHours < 48) {
		return `About ${ledHours.toFixed(1)} hours of a 10 W LED bulb.`;
	}
	const km =
		impactFromEnergy(energyWh, gPerKwh).co2g * EQUIVALENTS.carKmPerGCo2;
	const charges = energyWh * EQUIVALENTS.phoneChargesPerWh;
	const kmText = km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString();
	return `About ${kmText} km in a petrol car, or ${Math.round(charges).toLocaleString()} phone charges.`;
}
