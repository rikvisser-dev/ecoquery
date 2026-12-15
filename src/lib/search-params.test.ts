import { describe, expect, it } from "vitest";

import { pageParam, textParam } from "./search-params";

describe("textParam", () => {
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

describe("pageParam", () => {
	it("keeps whole numbers from 1 up", () => {
		expect(pageParam(1)).toBe(1);
		expect(pageParam(37)).toBe(37);
	});

	it("falls back to the first page", () => {
		expect(pageParam(undefined)).toBe(1);
		expect(pageParam(0)).toBe(1);
		expect(pageParam(-2)).toBe(1);
		expect(pageParam(1.5)).toBe(1);
		expect(pageParam(Number.NaN)).toBe(1);
		expect(pageParam("2")).toBe(1);
	});
});
