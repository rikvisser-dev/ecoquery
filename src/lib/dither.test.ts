import { describe, expect, it } from "vitest";

import { fbm, fbmAbove, hash } from "./dither";

const POINTS = 20_000;
/** The globe's cloud cover uses 0.68; the rest cover both tails. */
const THRESHOLDS = [0.2, 0.45, 0.5, 0.6, 0.68, 0.75, 0.9];

describe("fbmAbove", () => {
	it("gives the same answer as comparing fbm", () => {
		let mismatches = 0;
		let above = 0;
		for (let n = 0; n < POINTS; n += 1) {
			// Spread over the ranges the illustrations sample
			const x = hash(n, 1, 7) * 40 - 20;
			const y = hash(n, 2, 7) * 40 - 20;
			const z = hash(n, 3, 7) * 40 - 20;
			for (const threshold of THRESHOLDS) {
				const expected = fbm(x, y, z) > threshold;
				if (fbmAbove(x, y, z, threshold) !== expected) {
					mismatches += 1;
				}
				if (expected) {
					above += 1;
				}
			}
		}
		expect(mismatches).toBe(0);
		// Both answers occur, so neither shortcut is the only path tested
		expect(above).toBeGreaterThan(0);
		expect(above).toBeLessThan(POINTS * THRESHOLDS.length);
	});
});
