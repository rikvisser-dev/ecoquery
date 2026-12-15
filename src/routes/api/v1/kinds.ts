import { createFileRoute } from "@tanstack/react-router";

import {
	energyRangeWh,
	estimateEnergyWh,
	INTERACTION_TYPES,
} from "#/lib/impact";

const round = (wh: number): number => Math.round(wh * 1000) / 1000;

/** GET /api/v1/kinds: the usage kinds and their energy per use. Public. */
export const Route = createFileRoute("/api/v1/kinds")({
	server: {
		handlers: {
			GET: () =>
				Response.json(
					{
						kinds: Object.entries(INTERACTION_TYPES).map(([key, t]) => ({
							key,
							label: t.label,
							description: t.description,
							unit: t.unit,
							energyWh: round(estimateEnergyWh(key, 1)),
							lowWh: round(energyRangeWh(key, 1).lowWh),
							highWh: round(energyRangeWh(key, 1).highWh),
						})),
					},
					{ headers: { "cache-control": "public, max-age=3600" } }
				),
		},
	},
});
