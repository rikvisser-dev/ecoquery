import { createFileRoute } from "@tanstack/react-router";
import { ZodError } from "zod";

import { describeEntry } from "#/lib/agent-log";
import { usageEventProperties } from "#/lib/usage-event";
import {
	authenticate,
	errorResponse,
	logAgentUsage,
	userGridIntensity,
} from "#/server/agent";
import { capturePersonEvent } from "#/server/person-analytics";

/**
 * POST /api/v1/usage logs usage for the token's owner. The body is
 * agentLogSchema in src/lib/agent-log.ts; every field is optional.
 */
export const Route = createFileRoute("/api/v1/usage")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const body: unknown = await request.json().catch(() => null);
					if (body === null) {
						return Response.json(
							{ error: 'Send a JSON object, e.g. {"count": 1}.' },
							{ status: 400 }
						);
					}
					const [entry, gPerKwh] = await Promise.all([
						logAgentUsage(agentUser, body),
						userGridIntensity(agentUser),
					]);
					capturePersonEvent(request, agentUser, "usage_logged", {
						...usageEventProperties({ ...entry, source: "agent" }),
						via: "api",
					});
					return Response.json(
						{ entry, message: describeEntry(entry, gPerKwh) },
						{ status: 201 }
					);
				} catch (error) {
					if (error instanceof ZodError) {
						return Response.json(
							{ error: "Invalid usage.", issues: error.issues },
							{ status: 400 }
						);
					}
					return errorResponse(error);
				}
			},
		},
	},
});
