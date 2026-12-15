import { describe, expect, it } from "vitest";

import { findTypeahead } from "./typeahead";

const TOOLS = ["ChatGPT", "Claude", "Copilot", "Gemini", "Grok", "Other"];

describe(findTypeahead, () => {
	it("jumps to the first option that starts with the letter", () => {
		expect(findTypeahead(TOOLS, "g", -1)).toBe(3);
		expect(findTypeahead(TOOLS, "O", 0)).toBe(5);
	});

	it("cycles through matches when one letter is pressed again", () => {
		expect(findTypeahead(TOOLS, "c", 0)).toBe(1);
		expect(findTypeahead(TOOLS, "cc", 1)).toBe(2);
		expect(findTypeahead(TOOLS, "ccc", 2)).toBe(0);
	});

	it("narrows with more letters, staying put while the current one matches", () => {
		expect(findTypeahead(TOOLS, "cl", 0)).toBe(1);
		expect(findTypeahead(TOOLS, "cla", 1)).toBe(1);
		expect(findTypeahead(TOOLS, "gr", 3)).toBe(4);
	});

	it("returns -1 when nothing matches", () => {
		expect(findTypeahead(TOOLS, "z", 0)).toBe(-1);
		expect(findTypeahead(TOOLS, "", 0)).toBe(-1);
		expect(findTypeahead([], "a", -1)).toBe(-1);
	});
});
