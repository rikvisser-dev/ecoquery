import { createFileRoute } from "@tanstack/react-router";

import { exportQuerySchema, formatExport } from "#/lib/usage-export";
import { authenticate, errorResponse, exportUsage } from "#/server/agent";

const FILE_NAMES = {
	json: "ecoquery-data.json",
	csv: "ecoquery-usage.csv",
} as const;

const CONTENT_TYPES = {
	json: "application/json",
	csv: "text/csv; charset=utf-8",
} as const;

/**
 * GET /api/v1/export?format=json|csv&from=YYYY-MM-DD&to=YYYY-MM-DD:
 * everything stored about the token owner's usage. JSON holds the entries,
 * the chat imports and the settings; CSV holds the entries. Both dates are
 * optional and inclusive.
 */
export const Route = createFileRoute("/api/v1/export")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const query = exportQuerySchema.parse(
						Object.fromEntries(new URL(request.url).searchParams)
					);
					const data = await exportUsage(agentUser, query);
					return new Response(formatExport(data, query.format), {
						headers: {
							"content-type": CONTENT_TYPES[query.format],
							"content-disposition": `attachment; filename="${FILE_NAMES[query.format]}"`,
							"cache-control": "private, no-store",
						},
					});
				} catch (error) {
					return errorResponse(error);
				}
			},
		},
	},
});
