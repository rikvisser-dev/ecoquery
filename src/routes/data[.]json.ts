import { createFileRoute } from "@tanstack/react-router";

import { DATASET, DATASET_COMPILED } from "#/data";
import { OPERATOR } from "#/lib/site";

export const Route = createFileRoute("/data.json")({
	server: {
		handlers: {
			GET: () =>
				Response.json(
					{
						compiled: DATASET_COMPILED,
						compiledBy: { name: OPERATOR.name, url: OPERATOR.url },
						count: DATASET.length,
						records: DATASET,
					},
					{ headers: { "cache-control": "public, max-age=3600" } }
				),
		},
	},
});
