import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
	...ultracite,
	ignorePatterns: [
		...ultracite.ignorePatterns,
		".agents",
		"**/artifacts",
		"**/drizzle",
		"src/styles.css",
	],
	useTabs: true,
});
