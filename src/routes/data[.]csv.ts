import { createFileRoute } from "@tanstack/react-router";

import { DATASET } from "#/data";
import { toCsv } from "#/data/schema";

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
					},
				}),
		},
	},
});
