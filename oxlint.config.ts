import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import drizzle from "ultracite/oxlint/drizzle";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";

export default defineConfig({
	env: core.env,
	extends: [core, react, tanstack, vitest, drizzle],
	ignorePatterns: [...core.ignorePatterns, "**/artifacts", "**/drizzle"],
	rules: {
		"jsx-a11y/label-has-associated-control": [
			"error",
			{
				controlComponents: [
					"Input",
					"Select",
					"Textarea",
					"Checkbox",
					"Radio",
					"Slider",
				],
				depth: 3,
				labelComponents: ["Label"],
			},
		],
	},
});
