import { createFileRoute } from "@tanstack/react-router";

import { DATASET } from "#/data";
import { toCsv } from "#/data/schema";
import { DATASET_LICENSE } from "#/lib/site";

export const Route = createFileRoute("/data.csv")({
	server: {
		handlers: {
			GET: () =>
				new Response(toCsv(DATASET), {
					headers: {
						"content-type": "text/csv; charset=utf-8",
						"content-disposition":
							'attachment; filename="ecoquery-ai-impact.csv"',
						"cache-control": "public, max-age=3600",
						// A CSV has nowhere to say its licence, so the response does
						link: `<${DATASET_LICENSE.url}>; rel="license"`,
					},
				}),
		},
	},
});
