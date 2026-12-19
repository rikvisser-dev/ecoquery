/**
 * Where the site lives and how its public pages introduce themselves to
 * search engines and link previews. Kept free of imports so the Cloudflare
 * config and the OG image script can both read it.
 */

/** The one address the site is served from. Other attached domains redirect here (see src/start.ts). */
export const SITE_URL = "https://ecoquery.eu";
export const SITE_NAME = "EcoQuery";

/**
 * The company that created and operates EcoQuery, and is responsible for the
 * data it keeps. Named in the footer, the privacy and terms pages, sign-up,
 * emails and the home page's structured data.
 */
export const OPERATOR = {
	name: "RIVI Software",
	/** Who the terms are with, as RIVI Software's own terms name it. */
	legalName: "Rik Visser, trading as RIVI Software",
	url: "https://rivi.software",
	privacyEmail: "privacy@rivi.software",
	/** Questions about EcoQuery and its terms; the contact point for authorities under the DSA. */
	supportEmail: "support@rivi.software",
	/** Reports of illegal content stored in EcoQuery. */
	abuseEmail: "abuse@rivi.software",
	/** The year EcoQuery was first published, for the copyright notice. */
	since: 2026,
	/** RIVI Software's Organization record on its own site, so search engines link the two. */
	schemaId: "https://rivi.software/#organization",
} as const;

/** Where EcoQuery's source code is published. */
export const SOURCE_REPO = {
	name: "rivi-software/ecoquery",
	url: "https://github.com/rivi-software/ecoquery",
} as const;

/** The licence the dataset at /data is published under. */
export const DATASET_LICENSE = {
	name: "CC BY 4.0",
	url: "https://creativecommons.org/licenses/by/4.0/",
} as const;

/** The ecoquery CLI on npm (cli/package.json). */
export const CLI_PACKAGE = "@rivi-software/ecoquery";

/** Social preview images are drawn at this size (the 1.91:1 that every network crops to). */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/** Pages with a link-preview card of their own, drawn by scripts/og.tsx into public/og/. */
export type OgCard = "home" | "data" | "methodology" | "reduce";

/** A public page: it is listed in the sitemap and may appear in search results. */
export interface PageMeta {
	/** Search snippet and link preview text. */
	description: string;
	/** The link-preview card shown for the page: its own, or another page's. */
	og: OgCard;
	path: string;
	/** What a share button posts alongside the link. */
	shareText: string;
	/** Browser tab title, and the headline search results show. */
	title: string;
}

export const PAGES = {
	home: {
		path: "/",
		title: "EcoQuery: the environmental cost of AI",
		description:
			"What an AI prompt costs in energy, carbon and water, with the published ranges and sources, and what your own usage adds up to.",
		shareText:
			"What does an AI prompt cost the planet in energy, carbon and water?",
		og: "home",
	},
	data: {
		path: "/data",
		title: "Dataset: the energy, carbon and water cost of AI · EcoQuery",
		description:
			"Published figures on the energy, carbon and water cost of AI, each with its source, exact wording and what it leaves out. Download as CSV or JSON.",
		shareText:
			"An open dataset of published figures on the energy, carbon and water cost of AI, with sources.",
		og: "data",
	},
	methodology: {
		path: "/methodology",
		title: "How AI's energy, carbon and water are estimated · EcoQuery",
		description:
			"How EcoQuery turns published figures into estimates: ranges, independent sources, and what every number leaves out.",
		shareText:
			"How the energy, carbon and water cost of an AI prompt is estimated.",
		og: "methodology",
	},
	reduce: {
		path: "/reduce",
		title: "How to use less energy with AI · EcoQuery",
		description:
			"Five ways to use less energy with AI, biggest saving first: video, reasoning models, images, model size and how you ask.",
		shareText: "Five ways to use less energy with AI, biggest saving first.",
		og: "reduce",
	},
	privacy: {
		path: "/privacy",
		title: "Privacy · EcoQuery",
		description:
			"What EcoQuery stores and why. The site sets no cookies on its public pages, the text of your chats is never stored, and analytics are kept in the EU.",
		shareText: "What EcoQuery stores about you, and what it doesn't.",
		og: "home",
	},
	terms: {
		path: "/terms",
		title: "Terms of service · EcoQuery",
		description:
			"The terms for using EcoQuery: estimates, not measurements; your account and what you log; fair use; and the dataset's CC BY 4.0 licence.",
		shareText: "The terms for using EcoQuery.",
		og: "home",
	},
	contact: {
		path: "/contact",
		title: "Contact · EcoQuery",
		description:
			"Ask a question, suggest a source or correction for the data, or report a problem. Messages go to RIVI Software, which runs EcoQuery.",
		shareText: "Get in touch with the people behind EcoQuery.",
		og: "home",
	},
} satisfies Record<string, PageMeta>;

export type PageKey = keyof typeof PAGES;

export const absoluteUrl = (path: string): string =>
	new URL(path, SITE_URL).toString();

/** Image tags for a link-preview card. Its alt text is the share text of the page it was drawn for. */
const previewCard = (card: OgCard) => {
	const image = absoluteUrl(`/og/${card}.png`);
	return [
		{ property: "og:image", content: image },
		{ property: "og:image:width", content: String(OG_SIZE.width) },
		{ property: "og:image:height", content: String(OG_SIZE.height) },
		{ property: "og:image:alt", content: PAGES[card].shareText },
		{ name: "twitter:image", content: image },
	];
};

/**
 * Link-preview tags for every page. Public pages add their own title,
 * description and card with seo(); the rest, such as the sign-in forms, show
 * their tab title over the home page's card.
 */
export const SITE_META = [
	{ property: "og:site_name", content: SITE_NAME },
	{ property: "og:type", content: "website" },
	{ name: "twitter:card", content: "summary_large_image" },
	...previewCard("home"),
];

/** Title, description, canonical link and Open Graph / Twitter card tags for a public page. */
export const seo = (key: PageKey) => {
	const page: PageMeta = PAGES[key];
	const url = absoluteUrl(page.path);
	return {
		meta: [
			{ title: page.title },
			{ name: "description", content: page.description },
			{ property: "og:url", content: url },
			{ property: "og:title", content: page.title },
			{ property: "og:description", content: page.description },
			{ name: "twitter:title", content: page.title },
			{ name: "twitter:description", content: page.description },
			...previewCard(page.og),
		],
		links: [{ rel: "canonical", href: url }],
	};
};

/**
 * Head for a page that should stay out of search results: the sign-in forms,
 * which every page links to but which say nothing a search should find.
 */
export const unlisted = (title: string) => ({
	meta: [{ title }, { name: "robots", content: "noindex" }],
});

/** Every public page, for search engines. Served at /sitemap.xml and named in public/robots.txt. */
export const sitemapXml = (): string =>
	[
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...Object.values(PAGES).map(
			(page) => `\t<url><loc>${absoluteUrl(page.path)}</loc></url>`
		),
		"</urlset>",
		"",
	].join("\n");

/** A head script entry carrying schema.org data. */
export const jsonLd = (data: object) => ({
	type: "application/ld+json",
	children: JSON.stringify(data),
});

const ORGANIZATION = {
	"@type": "Organization",
	"@id": OPERATOR.schemaId,
	name: OPERATOR.name,
	url: `${OPERATOR.url}/`,
} as const;

/**
 * Schema.org data for the home page: EcoQuery is a website that RIVI Software
 * created and publishes.
 */
export const SITE_STRUCTURED_DATA = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "WebSite",
			"@id": `${SITE_URL}/#website`,
			name: SITE_NAME,
			url: `${SITE_URL}/`,
			description: PAGES.home.description,
			inLanguage: "en",
			creator: { "@id": OPERATOR.schemaId },
			publisher: { "@id": OPERATOR.schemaId },
		},
		ORGANIZATION,
	],
};

/** Facts about the dataset, passed in so this module stays free of imports. */
export interface DatasetFacts {
	/** When the figures were last compiled, as YYYY-MM. */
	compiled: string;
	/** Distinct documents the figures were read from. */
	documents: number;
	records: number;
}

/**
 * Schema.org data for /data, so search engines know it is a dataset (Google
 * lists those in Dataset Search) and where its downloads are.
 */
export const datasetStructuredData = ({
	compiled,
	documents,
	records,
}: DatasetFacts) => {
	const url = absoluteUrl(PAGES.data.path);
	return {
		"@context": "https://schema.org",
		"@type": "Dataset",
		"@id": `${url}#dataset`,
		name: "The energy, carbon and water cost of AI: published figures",
		description: `${records} published figures from ${documents} documents on what AI costs in energy, carbon and water. Each one keeps the sentence it came from, what the source counted and what it left out. Numbers a company reports about itself are marked, because nobody outside can check them.`,
		url,
		keywords: [
			"artificial intelligence",
			"energy use",
			"carbon emissions",
			"water use",
			"data centres",
			"AI inference",
			"AI training",
		],
		inLanguage: "en",
		isAccessibleForFree: true,
		license: DATASET_LICENSE.url,
		dateModified: compiled,
		creator: ORGANIZATION,
		publisher: ORGANIZATION,
		distribution: [
			{
				"@type": "DataDownload",
				encodingFormat: "text/csv",
				contentUrl: absoluteUrl("/data.csv"),
			},
			{
				"@type": "DataDownload",
				encodingFormat: "application/json",
				contentUrl: absoluteUrl("/data.json"),
			},
		],
	};
};
