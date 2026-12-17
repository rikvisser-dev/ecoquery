import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
	absoluteUrl,
	DATASET_LICENSE,
	datasetStructuredData,
	PAGES,
	seo,
	SITE_URL,
	sitemapXml,
	unlisted,
} from "#/lib/site";

/** Roughly where Google cuts a result's title and snippet short. */
const MAX_TITLE = 60;
const MAX_DESCRIPTION = 160;

type Meta = Partial<Record<"content" | "name" | "property" | "title", string>>;

const content = (meta: Meta[], key: string) =>
	meta.find((m) => m.name === key || m.property === key)?.content;

describe(seo, () => {
	it("points the canonical link and og:url at the page itself", () => {
		const { meta, links } = seo("data");
		expect(links).toStrictEqual([
			{ rel: "canonical", href: `${SITE_URL}/data` },
		]);
		expect(content(meta, "og:url")).toBe(`${SITE_URL}/data`);
	});

	it("shows the home card, described as such, for a page without its own", () => {
		const { meta } = seo("privacy");
		expect(content(meta, "og:image")).toBe(`${SITE_URL}/og/home.png`);
		expect(content(meta, "og:image:alt")).toBe(PAGES.home.shareText);
	});

	it("keeps every title and description short enough to show in full", () => {
		for (const page of Object.values(PAGES)) {
			expect(page.title.length).toBeLessThanOrEqual(MAX_TITLE);
			expect(page.description.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
		}
	});
});

describe(unlisted, () => {
	it("asks search engines not to list the page", () => {
		expect(unlisted("Sign in · EcoQuery").meta).toContainEqual({
			name: "robots",
			content: "noindex",
		});
	});
});

describe(sitemapXml, () => {
	it("lists every public page once", () => {
		const locs = [...sitemapXml().matchAll(/<loc>(?<url>[^<]+)<\/loc>/gu)].map(
			(m) => m.groups?.url
		);
		expect(locs).toStrictEqual(
			Object.values(PAGES).map((p) => absoluteUrl(p.path))
		);
	});
});

describe("robots.txt", () => {
	const rules = readFileSync("public/robots.txt", "utf-8")
		.split("\n")
		.filter((line) => line.startsWith("Disallow:"))
		.map((line) => line.slice("Disallow:".length).trim());
	// Rules match from the start of the path; a trailing "$" ends the match.
	const blocked = (path: string) =>
		rules.some((rule) =>
			rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule)
		);

	it("lets search engines read the public pages and the sign-in forms", () => {
		const open = [
			...Object.values(PAGES).map((p) => p.path),
			"/login",
			"/signup",
			"/forgot-password",
			"/reset-password",
		];
		expect(open.filter(blocked)).toStrictEqual([]);
	});

	it("keeps them out of the signed-in pages", () => {
		const signedIn = ["/dashboard", "/insights", "/log", "/history"];
		expect(signedIn.filter((path) => !blocked(path))).toStrictEqual([]);
	});
});

describe(datasetStructuredData, () => {
	const data = datasetStructuredData({
		compiled: "2026-12",
		documents: 40,
		records: 120,
	});

	it("has the description length Google asks for", () => {
		expect(data.description.length).toBeGreaterThanOrEqual(50);
		expect(data.description).toContain("120 published figures from 40");
	});

	it("names the licence the terms give the dataset", () => {
		expect(data.license).toBe("https://creativecommons.org/licenses/by/4.0/");
		expect(data.license).toBe(DATASET_LICENSE.url);
	});

	it("links both downloads", () => {
		expect(data.distribution.map((d) => d.contentUrl)).toStrictEqual([
			`${SITE_URL}/data.csv`,
			`${SITE_URL}/data.json`,
		]);
	});
});
