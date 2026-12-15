// biome-ignore lint/correctness/noUndeclaredDependencies: vitest comes from the app's package.json; the published CLI has no dependencies.
import { describe, expect, it } from "vitest";

import { modelFromTranscript } from "./ecoquery.mjs";

const line = (value) => JSON.stringify(value);

describe("modelFromTranscript", () => {
	it("finds the last assistant model and drops its date", () => {
		const transcript = [
			line({ type: "user", message: { role: "user", content: "hi" } }),
			line({
				type: "assistant",
				message: { model: "claude-sonnet-4-5-20250929" },
			}),
			line({
				type: "assistant",
				message: { model: "claude-opus-4-5-20251101" },
			}),
			line({ type: "user", message: { content: "tool result" } }),
		].join("\n");
		expect(modelFromTranscript(transcript)).toBe("claude-opus-4-5");
	});

	it("skips synthetic messages and a line cut off at the start", () => {
		const transcript = [
			'stant","message":{"model":"cut-off"}}',
			line({ type: "assistant", message: { model: "claude-haiku-4-5" } }),
			line({ type: "assistant", message: { model: "<synthetic>" } }),
		].join("\n");
		expect(modelFromTranscript(transcript)).toBe("claude-haiku-4-5");
	});

	it("returns null when there is no assistant message", () => {
		expect(modelFromTranscript("")).toBeNull();
		expect(modelFromTranscript(line({ type: "user" }))).toBeNull();
	});
});

describe("version", () => {
	it("matches package.json", async () => {
		const { readFile } = await import("node:fs/promises");
		const pkg = JSON.parse(
			await readFile(new URL("./package.json", import.meta.url), "utf8")
		);
		const source = await readFile(
			new URL("./ecoquery.mjs", import.meta.url),
			"utf8"
		);
		expect(source).toContain(`const VERSION = "${pkg.version}";`);
	});
});
