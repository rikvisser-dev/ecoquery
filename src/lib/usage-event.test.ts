import { describe, expect, it } from "vitest";

import { usageEventProperties } from "./usage-event";

describe(usageEventProperties, () => {
	it("names tools and models from the site's own lists", () => {
		expect(
			usageEventProperties({
				source: "form",
				tool: "ChatGPT",
				kind: "text-short",
				model: "gpt-5-mini",
				count: 3,
			})
		).toStrictEqual({
			source: "form",
			kind: "text-short",
			count: 3,
			tool: "ChatGPT",
			model: "gpt-5-mini",
		});
	});

	it("sends anything else an agent typed as other", () => {
		expect(
			usageEventProperties({
				source: "agent",
				tool: "Acme's secret project bot",
				kind: "text-reasoning",
				model: "internal-model-codename",
				count: 1,
			})
		).toMatchObject({ tool: "other", model: "other" });
	});

	it("says when there is no tool or model", () => {
		expect(
			usageEventProperties({
				source: "agent",
				kind: "text-standard",
				model: null,
				count: 1,
			})
		).toMatchObject({ tool: "none", model: "none" });
	});
});
