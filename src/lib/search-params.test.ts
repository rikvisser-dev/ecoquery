import { describe, expect, it } from "vitest";

import { choiceParam, pageParam, textParam } from "./search-params";

describe(textParam, () => {
	it("keeps text", () => {
		expect(textParam("/dashboard")).toBe("/dashboard");
		expect(textParam("")).toBe("");
	});

	it("drops anything else", () => {
		expect(textParam(undefined)).toBeUndefined();
		expect(textParam(null)).toBeUndefined();
		expect(textParam(42)).toBeUndefined();
		expect(textParam({ redirect: "/x" })).toBeUndefined();
	});
});

describe(pageParam, () => {
	it("keeps whole numbers from 1 up", () => {
		expect(pageParam(1)).toBe(1);
		expect(pageParam(37)).toBe(37);
	});

	it.each([undefined, 0, -2, 1.5, Number.NaN, "2"])(
		"falls back to the first page for %s",
		(value) => {
			expect(pageParam(value)).toBe(1);
		}
	);
});

describe(choiceParam, () => {
	const SIZES = ["small", "large"] as const;

	it("keeps one of the choices", () => {
		expect(choiceParam("large", SIZES, "small")).toBe("large");
	});

	it("falls back for anything else", () => {
		expect(choiceParam(undefined, SIZES, "small")).toBe("small");
		expect(choiceParam("huge", SIZES, "small")).toBe("small");
		expect(choiceParam("Large", SIZES, "small")).toBe("small");
		expect(choiceParam(["large"], SIZES, "small")).toBe("small");
		expect(choiceParam(1, SIZES, "small")).toBe("small");
	});
});
