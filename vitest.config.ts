import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests cover the pure logic in src/lib and the CLI. They run in Node, without the
// Cloudflare plugin, so nothing here may import cloudflare:workers.
export default defineConfig({
	resolve: {
		alias: { "#": fileURLToPath(new URL("src", import.meta.url)) },
	},
	test: {
		include: ["src/**/*.test.ts", "cli/**/*.test.mjs", "scripts/**/*.test.mjs"],
	},
});
