import { createFileRoute } from "@tanstack/react-router";

import { DATASET, DATASET_COMPILED } from "#/data";

export const Route = createFileRoute("/data.json")({
	server: {
		handlers: {
			GET: () =>
				Response.json(
					{
						compiled: DATASET_COMPILED,
						count: DATASET.length,
						records: DATASET,
					},
					{ headers: { "cache-control": "public, max-age=3600" } },
				),
		},
	},
});
