import { describe, expect, it } from "vitest";

import { stripQueryStrings, withoutQuery } from "./url-privacy";

describe(withoutQuery, () => {
	it("drops the token from a password-reset link", () => {
		expect(
			withoutQuery("https://ecoquery.eu/reset-password?token=abc123&error=x")
		).toBe("https://ecoquery.eu/reset-password");
	});

	it("keeps the fragment", () => {
		expect(withoutQuery("https://ecoquery.eu/data?sort=asc#sources")).toBe(
			"https://ecoquery.eu/data#sources"
		);
	});

	it("leaves URLs without a query string exactly as they were", () => {
		expect(withoutQuery("https://ecoquery.eu")).toBe("https://ecoquery.eu");
		expect(withoutQuery("https://ecoquery.eu/methodology")).toBe(
			"https://ecoquery.eu/methodology"
		);
	});

	it("leaves anything that is not an absolute URL alone", () => {
		expect(withoutQuery("/login?redirect=/dashboard")).toBe(
			"/login?redirect=/dashboard"
		);
		expect(withoutQuery("Failed to fetch https://x.test/?a=1")).toBe(
			"Failed to fetch https://x.test/?a=1"
		);
		expect(withoutQuery("https://exa mple.test/?a=1")).toBe(
			"https://exa mple.test/?a=1"
		);
	});
});

describe(stripQueryStrings, () => {
	it("cleans URLs at any depth and leaves other values alone", () => {
		const properties = {
			$current_url: "https://ecoquery.eu/reset-password?token=abc123",
			$referrer: "https://www.google.com/search?q=ai+energy",
			$initial_person_info: {
				u: "https://ecoquery.eu/reset-password?token=abc123",
				r: "$direct",
			},
			$exception_list: [
				{ stacktrace: { frames: [{ filename: "https://ecoquery.eu/x?y=1" }] } },
			],
			utm_source: "newsletter",
			$screen_height: 900,
			$is_identified: false,
		};

		stripQueryStrings(properties);

		expect(properties).toStrictEqual({
			$current_url: "https://ecoquery.eu/reset-password",
			$referrer: "https://www.google.com/search",
			$initial_person_info: {
				u: "https://ecoquery.eu/reset-password",
				r: "$direct",
			},
			$exception_list: [
				{ stacktrace: { frames: [{ filename: "https://ecoquery.eu/x" }] } },
			],
			utm_source: "newsletter",
			$screen_height: 900,
			$is_identified: false,
		});
	});
});
