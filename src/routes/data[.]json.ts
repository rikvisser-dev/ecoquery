import { createFileRoute } from "@tanstack/react-router";

import { DATASET, DATASET_COMPILED } from "#/data";
import { DATASET_LICENSE, OPERATOR } from "#/lib/site";

export const Route = createFileRoute("/data.json")({
	server: {
		handlers: {
			GET: () =>
				Response.json(
					{
						compiled: DATASET_COMPILED,
						compiledBy: { name: OPERATOR.name, url: OPERATOR.url },
						license: DATASET_LICENSE,
						count: DATASET.length,
						records: DATASET,
					},
					{ headers: { "cache-control": "public, max-age=3600" } }
				),
		},
	},
});
