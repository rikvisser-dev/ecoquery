import { describe, expect, it } from "vitest";

import { choiceParam, pageParam, queryParam, textParam } from "./search-params";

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

describe(queryParam, () => {
	it("keeps text", () => {
		expect(queryParam("gemini water")).toBe("gemini water");
	});

	it("turns numbers and booleans the router parsed back into text", () => {
		expect(queryParam(2025)).toBe("2025");
		expect(queryParam(0.24)).toBe("0.24");
		expect(queryParam(true)).toBe("true");
	});

	it("drops anything else", () => {
		expect(queryParam(undefined)).toBeUndefined();
		expect(queryParam(null)).toBeUndefined();
		expect(queryParam(["a"])).toBeUndefined();
	});
});
