import { describe, expect, it } from "vitest";

import { record } from "../data";
import {
	AGENT_SESSION,
	AVERAGE_QUERY,
	comparison,
	DEFAULT_GRID,
	EXCLUDED,
	energyRangeWh,
	estimateEnergyWh,
	formatCo2,
	formatEnergy,
	formatKg,
	formatKgCo2,
	formatWater,
	GRIDS,
	gridIntensity,
	gridKey,
	INTERACTION_TYPES,
	impactFromEnergy,
	TRAINING,
	VIDEO_SCALING_BASIS,
	WATER,
} from "./impact";

const TWO_MINUTES = /2 minutes/u;
const TEN_HOURS = /10\.0 hours/u;
const PETROL_CAR_KM = /km in a petrol car/u;

describe(estimateEnergyWh, () => {
	it("multiplies the per-unit figure, training share included, by the count", () => {
		expect(estimateEnergyWh("text-standard", 10)).toBeCloseTo(
			(1 + TRAINING.whPerPrompt) * 10
		);
		expect(estimateEnergyWh("video", 2)).toBe(840);
	});

	it("rejects unknown kinds", () => {
		expect(() => estimateEnergyWh("telepathy", 1)).toThrow(
			"Unknown interaction kind: telepathy"
		);
	});
});

describe(impactFromEnergy, () => {
	it("uses the US data-centre grid by default", () => {
		const impact = impactFromEnergy(1000);
		expect(impact.co2g).toBe(GRIDS.usDataCentres.gPerKwh);
		expect(impact.waterOnsiteMl).toBeCloseTo(1150);
		expect(impact.waterMl).toBeCloseTo(5670);
	});

	it("scales carbon with the chosen grid but not water or energy", () => {
		const clean = impactFromEnergy(1000, GRIDS.clean.gPerKwh);
		const coal = impactFromEnergy(1000, GRIDS.coal.gPerKwh);
		expect(clean.co2g).toBeLessThan(coal.co2g);
		expect(clean.waterMl).toBe(coal.waterMl);
		expect(clean.energyWh).toBe(coal.energyWh);
	});
});

describe(gridIntensity, () => {
	it("falls back to the default grid for unknown or missing keys", () => {
		expect(gridIntensity("eu")).toBe(GRIDS.eu.gPerKwh);
		expect(gridIntensity("atlantis")).toBe(GRIDS.usDataCentres.gPerKwh);
		expect(gridIntensity(null)).toBe(GRIDS.usDataCentres.gPerKwh);
	});
});

describe(gridKey, () => {
	it("keeps a grid we know and falls back to the default for anything else", () => {
		expect(gridKey("eu")).toBe("eu");
		expect(gridKey("atlantis")).toBe(DEFAULT_GRID);
		expect(gridKey(null)).toBe(DEFAULT_GRID);
		// Inherited object keys are not grids
		expect(gridKey("toString")).toBe(DEFAULT_GRID);
	});
});

describe("formatters", () => {
	it.each([
		["formatEnergy", formatEnergy, 0.3, "0.30 Wh"],
		["formatEnergy", formatEnergy, 45, "45 Wh"],
		["formatEnergy", formatEnergy, 2190, "2.19 kWh"],
		["formatCo2", formatCo2, 986, "986 g CO₂e"],
		["formatCo2", formatCo2, 1500, "1.50 kg CO₂e"],
		["formatWater", formatWater, 0.33, "0.3 mL"],
		["formatWater", formatWater, 2410, "2.41 L"],
	] as const)(
		"switch units as values grow: %s(%s) is %s",
		(_name, format, value, text) => {
			expect(format(value)).toBe(text);
		}
	);
});

describe(comparison, () => {
	it("picks a unit that suits the size", () => {
		expect(comparison(0.3)).toMatch(TWO_MINUTES);
		expect(comparison(100)).toMatch(TEN_HOURS);
		expect(comparison(2190)).toMatch(PETROL_CAR_KM);
	});
});

describe(formatKg, () => {
	it.each([
		[0, "0 kg"],
		[20.3, "0.0203 kg"],
		[742, "0.742 kg"],
		[4430, "4.43 kg"],
		[56_700, "56.7 kg"],
		[1_234_000, "1234 kg"],
	])(
		"always uses kilograms, with more decimals for small amounts: %s g is %s",
		(grams, text) => {
			expect(formatKg(grams)).toBe(text);
		}
	);

	it("labels carbon as CO₂e", () => {
		expect(formatKgCo2(742)).toBe("0.742 kg CO₂e");
	});
});

describe("published ranges", () => {
	it.each(Object.entries(INTERACTION_TYPES))(
		"brackets the central figure for %s",
		(kind, t) => {
			expect(t.lowWh).toBeLessThan(t.whPerUnit);
			expect(t.highWh).toBeGreaterThan(t.whPerUnit);
			const r = energyRangeWh(kind, 10);
			expect(r.lowWh).toBeCloseTo((t.lowWh + t.trainingWh) * 10);
			expect(r.highWh).toBeCloseTo((t.highWh + t.trainingWh) * 10);
		}
	);
});

describe("every coefficient cites the dataset", () => {
	const ids = [
		...Object.values(INTERACTION_TYPES).flatMap((t) => t.basis),
		...Object.values(GRIDS).map((g) => g.basis),
		...EXCLUDED.map((x) => x.basis),
		WATER.onsiteBasis,
		WATER.electricityBasis,
		AVERAGE_QUERY.basis,
		TRAINING.basis,
		...AGENT_SESSION.basis,
		VIDEO_SCALING_BASIS,
	];

	it.each(ids)("%s exists", (id) => {
		expect(() => record(id)).not.toThrow();
	});

	it("uses the grid figures the sources give", () => {
		for (const g of Object.values(GRIDS)) {
			expect(Math.round(record(g.basis).value ?? 0)).toBe(g.gPerKwh);
		}
		expect(record(AVERAGE_QUERY.basis).value).toBe(AVERAGE_QUERY.whPerUnit);
		expect(record(TRAINING.basis).value).toBe(TRAINING.whPerPrompt);
		expect(record(WATER.onsiteBasis).value).toBe(WATER.onsiteLPerKwh);
		expect(record(WATER.electricityBasis).value).toBe(WATER.electricityLPerKwh);
	});

	it("quotes the two agent-session estimates as their sources give them", () => {
		const [lowSession, highSession] = AGENT_SESSION.basis.map(record);
		expect(lowSession.unit).toBe("Wh");
		expect(lowSession.value).toBe(AGENT_SESSION.lowWh);
		expect(highSession.unit).toBe("kWh");
		expect((highSession.value ?? 0) * 1000).toBe(AGENT_SESSION.highWh);
	});
});
