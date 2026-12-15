import { createFileRoute } from "@tanstack/react-router";

import source from "../../cli/ecoquery.mjs?raw";

/**
 * The ecoquery CLI, served from the site so it can be installed with curl
 * (see Settings → Agents). The source is cli/ecoquery.mjs.
 */
export const Route = createFileRoute("/cli.mjs")({
	server: {
		handlers: {
			GET: () =>
				new Response(source, {
					headers: {
						"content-type": "text/javascript; charset=utf-8",
						"cache-control": "public, max-age=3600",
					},
				}),
		},
	},
});
