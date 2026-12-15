import { createFileRoute } from "@tanstack/react-router";

import { describeFootprint, footprintSchema } from "#/lib/agent-log";
import { authenticate, errorResponse, getFootprint } from "#/server/agent";

/** GET /api/v1/footprint?days=30: the token owner's recent usage. */
export const Route = createFileRoute("/api/v1/footprint")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const days = new URL(request.url).searchParams.get("days");
					const parsed = footprintSchema.safeParse({
						days: days ? Number(days) : undefined,
					});
					if (!parsed.success) {
						return Response.json(
							{ error: "days must be a whole number from 1 to 366." },
							{ status: 400 }
						);
					}
					const footprint = await getFootprint(agentUser, parsed.data.days);
					return Response.json({
						footprint,
						message: describeFootprint(footprint),
					});
				} catch (error) {
					return errorResponse(error);
				}
			},
		},
	},
});
