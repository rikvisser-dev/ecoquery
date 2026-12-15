/**
 * Where the site lives and how its public pages introduce themselves to
 * search engines and link previews. Kept free of imports so the Cloudflare
 * config and the OG image script can both read it.
 */

/** The one address the site is served from. Other attached domains redirect here (see src/start.ts). */
export const SITE_URL = "https://ecoquery.eu";
export const SITE_NAME = "EcoQuery";

/** The ecoquery CLI on npm (cli/package.json). */
export const CLI_PACKAGE = "@rivi-software/ecoquery";

/** Social preview images are drawn at this size (the 1.91:1 that every network crops to). */
export const OG_SIZE = { width: 1200, height: 630 } as const;

export interface PageMeta {
	/** Search snippet and link preview text. */
	description: string;
	/** Basename of the generated image in public/og/. */
	og: string;
	path: string;
	/** What a share button posts alongside the link. */
	shareText: string;
	/** Browser tab title. */
	title: string;
}

export const PAGES = {
	home: {
		path: "/",
		title: "EcoQuery: the environmental cost of AI",
		description:
			"What a prompt costs in energy, carbon and water, and what your own usage adds up to.",
		shareText:
			"What does an AI prompt cost the planet in energy, carbon and water?",
		og: "home",
	},
	data: {
		path: "/data",
		title: "The dataset · EcoQuery",
		description:
			"Published figures on the energy, carbon and water cost of AI, each with its source, exact wording and what it leaves out.",
		shareText:
			"An open dataset of published figures on the energy, carbon and water cost of AI, with sources.",
		og: "data",
	},
	methodology: {
		path: "/methodology",
		title: "Methodology · EcoQuery",
		description:
			"How EcoQuery turns published figures into estimates: ranges, independent sources, and what every number leaves out.",
		shareText:
			"How the energy, carbon and water cost of an AI prompt is estimated.",
		og: "methodology",
	},
	reduce: {
		path: "/reduce",
		title: "Using less · EcoQuery",
		description:
			"Practical ways to use less energy with AI, ranked by how much they save.",
		shareText: "Five ways to use less energy with AI, biggest saving first.",
		og: "reduce",
	},
} satisfies Record<string, PageMeta>;

export type PageKey = keyof typeof PAGES;

export function absoluteUrl(path: string): string {
	return new URL(path, SITE_URL).toString();
}

/** Title, description, canonical link and Open Graph / Twitter card tags for a public page. */
export function seo(key: PageKey) {
	const page: PageMeta = PAGES[key];
	const url = absoluteUrl(page.path);
	const image = absoluteUrl(`/og/${page.og}.png`);
	return {
		meta: [
			{ title: page.title },
			{ name: "description", content: page.description },
			{ property: "og:site_name", content: SITE_NAME },
			{ property: "og:type", content: "website" },
			{ property: "og:url", content: url },
			{ property: "og:title", content: page.title },
			{ property: "og:description", content: page.description },
			{ property: "og:image", content: image },
			{ property: "og:image:width", content: String(OG_SIZE.width) },
			{ property: "og:image:height", content: String(OG_SIZE.height) },
			{ property: "og:image:alt", content: page.shareText },
			{ name: "twitter:card", content: "summary_large_image" },
			{ name: "twitter:title", content: page.title },
			{ name: "twitter:description", content: page.description },
			{ name: "twitter:image", content: image },
		],
		links: [{ rel: "canonical", href: url }],
	};
}
