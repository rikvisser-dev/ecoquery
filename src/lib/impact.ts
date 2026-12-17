/**
 * Impact estimation model.
 *
 * Every number the site shows is computed here, and every coefficient here
 * points at records in the dataset (src/data/ai-impact.json) through `basis`.
 * Published figures disagree by an order of magnitude or more, so each
 * coefficient has a low and a high, and the site shows the range wherever it
 * shows a total.
 *
 * Where sources disagree and there is no way to tell which is right, the
 * headline figure is the upper end of the estimates for the typical case,
 * not the middle. Company figures are the lowest published and cannot be
 * checked from outside, and every boundary question (training, water for
 * electricity, which grid) is settled by counting rather than leaving out.
 * The single most extreme configuration is kept as `highWh`, not used as the
 * headline.
 *
 * What the figures still do not include is listed in EXCLUDED below.
 */

export type InteractionKind = keyof typeof INTERACTION_TYPES;

/**
 * Energy to pretrain the model, shared out over the queries it has served:
 * OpenAI's figure for a recent flagship model. It is the only published
 * per-query training figure, so it is used for every text kind. OpenAI
 * advises against adding it to inference; this site adds it, because the
 * training was done to serve these queries. It leaves out post-training and
 * the experiments before the final run, which for BLOOM used more than the
 * final run did. No per-image figure exists. For video there is one modelled
 * estimate (training is about a third of the electricity of video services),
 * built on assumed retraining rates, so nothing is added for images or video.
 */
export const TRAINING = {
	whPerPrompt: 2.43,
	basis: "text-inference-openai-6",
} as const;

export const INTERACTION_TYPES = {
	"text-short": {
		label: "Short text prompt",
		description: 'Quick question or rewrite with a small or "mini" model',
		unit: "prompt",
		whPerUnit: 0.2,
		lowWh: 0.03,
		highWh: 0.83,
		trainingWh: TRAINING.whPerPrompt,
		rationale:
			"Small open models measure 0.03 to 0.05 Wh per short answer; a small commercial model (GPT-4.1 nano) is estimated at 0.21 Wh, and 0.83 Wh for a long prompt. The commercial figure is used.",
		basis: [
			"text-inference-jegham-et-al-arxiv-2505-6",
			"text-inference-mit-technology-review-2",
			"text-inference-luccioni-jernite-strubel-1",
		],
	},
	"text-standard": {
		label: "Standard chat prompt",
		description: "A typical short exchange with a frontier chat model",
		unit: "prompt",
		whPerUnit: 1,
		lowWh: 0.16,
		highWh: 3,
		trainingWh: TRAINING.whPerPrompt,
		rationale:
			"Company medians are 0.24 and 0.33 Wh. Independent estimates run from 0.3 Wh (GPT-4o) to 0.95 Wh (Claude 3.7 Sonnet) for a short answer, and an aggregate of 134 published estimates spans 0.16 to 0.99 Wh. The upper end is used. A medium-length prompt to the same model is estimated at 3 Wh.",
		basis: [
			"text-inference-jegham-et-al-arxiv-2505-5",
			"text-inference-abderaouf-bahi-arxiv-261-1",
			"text-inference-jegham-et-al-arxiv-2505-1",
			"text-inference-oviedo-et-al-arxiv-2509-1",
			"text-inference-epoch-ai-1",
			"text-inference-openai-1",
			"text-inference-google-1",
		],
	},
	"text-reasoning": {
		label: "Long or reasoning prompt",
		description:
			'Long documents, "thinking" modes, coding agents or deep research steps',
		unit: "prompt",
		whPerUnit: 12,
		lowWh: 2,
		highWh: 30,
		trainingWh: TRAINING.whPerPrompt,
		rationale:
			"Modelled medians for reasoning queries are 3.9 and 4.7 Wh; a widely used commercial reasoning model (o3) on a long prompt is estimated at 12.2 Wh, and DeepSeek-R1 on its own service at 19 to 29 Wh. The commercial figure is used. A whole coding-agent task is many prompts' worth: 150 Wh in one aggregate of estimates, and 269 Wh for one measured on a small server.",
		basis: [
			"text-inference-jegham-et-al-arxiv-2505-3",
			"text-inference-jegham-et-al-arxiv-2505-4",
			"text-inference-oviedo-et-al-arxiv-2509-2",
			"text-inference-abderaouf-bahi-arxiv-261-2",
			"text-inference-abderaouf-bahi-arxiv-261-3",
			"text-inference-luo-et-al-1",
			"text-inference-epoch-ai-2",
		],
	},
	image: {
		label: "Image generation",
		description: "One generated image",
		unit: "image",
		whPerUnit: 2.9,
		lowWh: 0.3,
		highWh: 11.5,
		trainingWh: 0,
		rationale:
			"Measured open models: a mean of 2.9 Wh and a median of 1.35 Wh across models, 0.6 to 1.2 Wh for one recent model with overhead, 11.5 Wh for the least efficient. The mean is used. Newer open models on newer chips measure 0.1 to 1.9 Wh for the graphics chip alone. Commercial tools publish nothing; the one outside estimate, for Midjourney in 2023, is 4.5 Wh.",
		basis: [
			"image-generation-acm-facct-2024-1",
			"image-generation-acm-facct-2024-2",
			"image-generation-acm-facct-2024-3",
			"image-generation-mit-technology-review-2",
			"image-generation-ml-energy-leaderboard-1",
			"image-generation-tomlinson-uci-1",
		],
	},
	video: {
		label: "Video generation",
		description: "One short generated clip, 5 to 12 seconds",
		unit: "clip",
		whPerUnit: 420,
		lowWh: 20,
		highWh: 1300,
		trainingWh: 0,
		rationale:
			"The least settled figure. An 8-second 720p clip from Sora 2 Pro is estimated at 315 to 534 Wh, and the heaviest open model measured uses 415 Wh; Veo 3 is put at about 30 Wh. The Sora and open-model figures agree and are used. A 12-second 1080p clip is estimated at 1,300 Wh. A model of all commercial text-to-video services puts the average at about 100 Wh per video, idle machines and training included.",
		basis: [
			"video-generation-arxiv-4",
			"video-generation-arxiv-2",
			"video-generation-arxiv-5",
			"video-generation-arxiv-6",
			"video-generation-abderaouf-bahi-arxiv-261-1",
			"video-generation-mit-technology-review-2",
			"video-generation-arxiv-3",
			"video-generation-coignion-1",
		],
	},
} as const satisfies Record<
	string,
	{
		label: string;
		description: string;
		unit: string;
		/** Answering one request, data-centre overhead included */
		whPerUnit: number;
		lowWh: number;
		highWh: number;
		/** Share of the energy used to train the model, per request */
		trainingWh: number;
		rationale: string;
		basis: readonly string[];
	}
>;

/** Energy per use with the training share added: the figure the site shows. */
export const totalWhPerUnit = (kind: string): number => {
	const type = typeOf(kind);
	return type.whPerUnit + type.trainingWh;
};

/**
 * The average query, as opposed to the typical (median) one. OpenAI's mean
 * across ChatGPT and Codex in July 2026: text, image and audio requests,
 * including the long coding and agent tasks that use most of the energy.
 * A company self-report, and the only published mean. `totalWh` adds the
 * training share.
 */
export const AVERAGE_QUERY = {
	label: "Average query",
	whPerUnit: 2.9,
	totalWh: 2.9 + TRAINING.whPerPrompt,
	basis: "text-inference-openai-3",
} as const;

/**
 * A whole coding-agent session, as two developers worked it out for their own
 * Claude Code use: the median of each. Estimates from token counts, not
 * measurements, and 15 times apart. The lower one had 24 requests in its
 * median session; the higher one about ten million tokens, with subagents.
 * Not used in any total: an agent turn is counted as one reasoning prompt.
 * Shown beside that count, because it cannot tell a short turn from a long one.
 */
export const AGENT_SESSION = {
	lowWh: 41,
	highWh: 600,
	basis: ["text-inference-simon-couch-1", "text-inference-climate-brink-1"],
} as const;

/**
 * The study behind the advice to test video short and small: across open
 * video models it found energy grows quadratically with resolution and with
 * length.
 */
export const VIDEO_SCALING_BASIS = "video-generation-arxiv-2";

/** Kind for a response in an imported chat export that doesn't name its model. */
export const IMPORT_KIND: InteractionKind = "text-standard";

/**
 * Default grid carbon intensity, gCO2e per kWh: the grids US data centres
 * actually draw on (Guidi et al.), where most chatbot traffic is served.
 * Location-based: no credit for a company's renewable-energy certificates.
 * Higher than the world average (458) and the US average; OpenAI's own
 * location-based figures for its US sites work out at 455 to 517.
 */
export const GRID_G_CO2_PER_KWH = 548;

/**
 * Carbon assumptions a user can pick. What matters is the grid feeding the
 * data centre, not where the user lives, so these are scenarios rather than
 * "your country". All are 2025 averages from Ember.
 */
export const GRIDS = {
	usDataCentres: {
		label: "US data-centre grids",
		note: "The default. The grids US data centres draw on, 48% dirtier than the US average.",
		gPerKwh: GRID_G_CO2_PER_KWH,
		basis: "grid-intensity-guidi-et-al-1",
	},
	world: {
		label: "World average",
		note: "The global electricity mix in 2025.",
		gPerKwh: 458,
		basis: "grid-intensity-ember-1",
	},
	us: {
		label: "United States average",
		note: "The whole US mix, cleaner than the grids its data centres use.",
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

export const DEFAULT_GRID: GridKey = "usDataCentres";

export const gridIntensity = (grid: string | null | undefined): number =>
	GRIDS[grid as GridKey]?.gPerKwh ?? GRID_G_CO2_PER_KWH;

/** A grid this model knows. Own keys only, so "toString" isn't one. */
export const isGridKey = (key: string): key is GridKey =>
	Object.hasOwn(GRIDS, key);

export const GRID_KEYS = Object.keys(GRIDS).filter(isGridKey);

/** The grid a saved setting names, or the default for one it doesn't. */
export const gridKey = (grid: string | null | undefined): GridKey =>
	grid && isGridKey(grid) ? grid : DEFAULT_GRID;

/**
 * Water consumed per kWh, in litres, in two parts.
 *
 * On-site: cooling at the data centre. Google's fleet average, the highest
 * of the published figures and one of few on a consumption basis. The US
 * average across all data centres is 0.36 (LBNL) and the EU average 0.58;
 * Li et al. use 0.55. Amazon reports the lowest, 0.12, counting withdrawal.
 *
 * Electricity: water consumed generating the power, for the places US data
 * centres actually are (LBNL). Older US averages give 2.18 and 3.14. Company
 * per-prompt figures mostly leave this part out, though it is the larger one.
 */
export const WATER = {
	onsiteLPerKwh: 1.15,
	onsiteRange: [0.12, 1.15],
	onsiteBasis: "water-google-2",
	electricityLPerKwh: 4.52,
	electricityRange: [2.18, 4.52],
	electricityBasis: "water-lawrence-berkeley-nation-5",
} as const;

export interface Impact {
	co2g: number;
	energyWh: number;
	/** On-site cooling plus electricity generation */
	waterMl: number;
	/** The on-site cooling part of waterMl */
	waterOnsiteMl: number;
}

const typeOf = (kind: string) => {
	const type = INTERACTION_TYPES[kind as InteractionKind];
	if (!type) {
		throw new Error(`Unknown interaction kind: ${kind}`);
	}
	return type;
};

/** Energy for some usage, training share included. */
export const estimateEnergyWh = (kind: string, count: number): number =>
	totalWhPerUnit(kind) * count;

/**
 * Low and high energy for the same usage, from the published spread. Both
 * include the training share: there is only the one figure for it.
 */
export const energyRangeWh = (
	kind: string,
	count: number
): { lowWh: number; highWh: number } => {
	const type = typeOf(kind);
	return {
		lowWh: (type.lowWh + type.trainingWh) * count,
		highWh: (type.highWh + type.trainingWh) * count,
	};
};

export const impactFromEnergy = (
	energyWh: number,
	gPerKwh: number = GRID_G_CO2_PER_KWH
): Impact => {
	const kwh = energyWh / 1000;
	const waterOnsiteMl = kwh * WATER.onsiteLPerKwh * 1000;
	return {
		energyWh,
		co2g: kwh * gPerKwh,
		waterMl: waterOnsiteMl + kwh * WATER.electricityLPerKwh * 1000,
		waterOnsiteMl,
	};
};

/**
 * What the figures above leave out. Shown on the site so the totals are not
 * mistaken for the whole footprint.
 */
export const EXCLUDED = [
	{
		title: "Building the model, not just training it",
		figure: "2.5×",
		text: "is how much the whole BLOOM project emitted, trial models and experiments included, compared with its final training run alone. The training share counted here covers one model's final pretraining only.",
		basis: "training-jmlr-1",
	},
	{
		title: "Making the hardware",
		figure: "10–22%",
		text: "of an AI system's lifetime emissions come from making the chips and servers rather than running them: 10% by Google's count for its own chips on grid power, 22% in an independent study of one model's training.",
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

export const formatEnergy = (wh: number): string => {
	if (wh >= 1_000_000) {
		return `${(wh / 1_000_000).toFixed(2)} MWh`;
	}
	if (wh >= 1000) {
		return `${(wh / 1000).toFixed(2)} kWh`;
	}
	if (wh >= 10) {
		return `${wh.toFixed(0)} Wh`;
	}
	return `${wh.toFixed(2)} Wh`;
};

export const formatCo2 = (g: number): string => {
	if (g >= 1_000_000) {
		return `${(g / 1_000_000).toFixed(2)} t CO₂e`;
	}
	if (g >= 1000) {
		return `${(g / 1000).toFixed(2)} kg CO₂e`;
	}
	if (g >= 10) {
		return `${g.toFixed(0)} g CO₂e`;
	}
	return `${g.toFixed(2)} g CO₂e`;
};

/** Carbon always in kilograms, e.g. "0.742 kg". Takes grams. */
export const formatKg = (g: number): string => {
	const kg = g / 1000;
	if (kg === 0) {
		return "0 kg";
	}
	// 100+ kg: 0 decimals, 10+: 1, 1+: 2, 0.1+: 3, below that: 4
	const index = [100, 10, 1, 0.1].findIndex((min) => kg >= min);
	const decimals = index === -1 ? 4 : index;
	return `${kg.toFixed(decimals)} kg`;
};

/** Carbon always in kilograms with the unit spelled out, e.g. "0.742 kg CO₂e". */
export const formatKgCo2 = (g: number): string => `${formatKg(g)} CO₂e`;

export const formatWater = (ml: number): string => {
	if (ml >= 1000) {
		return `${(ml / 1000).toFixed(2)} L`;
	}
	if (ml >= 10) {
		return `${ml.toFixed(0)} mL`;
	}
	return `${ml.toFixed(1)} mL`;
};

/** One-line everyday comparison for an amount of energy. */
export const comparison = (
	energyWh: number,
	gPerKwh: number = GRID_G_CO2_PER_KWH
): string => {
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
};
