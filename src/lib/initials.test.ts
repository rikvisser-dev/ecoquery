import { describe, expect, it } from "vitest";

import { initials } from "#/lib/initials";

describe(initials, () => {
	it("takes the first letters of the first and last name", () => {
		expect(initials("Ada Lovelace", "ada@example.com")).toBe("AL");
		expect(initials("Grace Brewster Murray Hopper", "g@example.com")).toBe(
			"GH"
		);
	});

	it("uses one letter for a one-word name", () => {
		expect(initials("ada", "ada@example.com")).toBe("A");
	});

	it("ignores extra spaces", () => {
		expect(initials("  Ada   Lovelace  ", "ada@example.com")).toBe("AL");
	});

	it("falls back to the email when there is no name", () => {
		expect(initials("", "zoe@example.com")).toBe("Z");
		expect(initials("   ", "zoe@example.com")).toBe("Z");
	});

	it("keeps accented and astral letters whole", () => {
		expect(initials("Élodie Ørsted", "e@example.com")).toBe("ÉØ");
		expect(initials("𝒜da", "a@example.com")).toBe("𝒜");
	});

	it("shows a question mark when there is nothing to go on", () => {
		expect(initials("", "")).toBe("?");
	});
});
