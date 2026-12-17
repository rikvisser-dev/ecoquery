import { execFileSync } from "node:child_process";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const SHORT_SHA_LENGTH = 7;

/**
 * The commit being built, in short form, for analytics events and error
 * reports to say which deploy they came from (src/lib/analytics.ts). Workers
 * Builds names it; a build on a computer asks git.
 */
const release = (): string => {
	try {
		const sha =
			process.env.WORKERS_CI_COMMIT_SHA ??
			execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" });
		return sha.trim().slice(0, SHORT_SHA_LENGTH);
	} catch {
		return "unknown";
	}
};

export default defineConfig({
	resolve: { tsconfigPaths: true },
	define: { "import.meta.env.VITE_RELEASE": JSON.stringify(release()) },
	environments: { client: { build: { sourcemap: true } } },
	plugins: [
		devtools(),
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
	],
});
