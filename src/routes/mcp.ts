import { createFileRoute } from "@tanstack/react-router";

import { describeEntry, describeFootprint } from "#/lib/agent-log";
import { handleMcpMessage, parseMcpBody } from "#/lib/mcp";
import {
	describeExport,
	formatExport,
	MAX_TOOL_ENTRIES,
} from "#/lib/usage-export";
import {
	authenticate,
	errorResponse,
	exportUsage,
	getFootprint,
	logAgentUsage,
	userGridIntensity,
} from "#/server/agent";

const ALLOW = { allow: "POST" };

/**
 * The MCP endpoint (Streamable HTTP, stateless, JSON replies only). Clients
 * send an API token as a bearer token. GET would open a server-sent event
 * stream, which this server doesn't offer, so it gets 405 as the spec says.
 */
export const Route = createFileRoute("/mcp")({
	server: {
		handlers: {
			GET: () => new Response(null, { status: 405, headers: ALLOW }),
			DELETE: () => new Response(null, { status: 405, headers: ALLOW }),
			POST: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const parsed = parseMcpBody(await request.text());
					if ("error" in parsed) {
						return Response.json(parsed.error, { status: 400 });
					}
					const reply = await handleMcpMessage(parsed.message, {
						log: async (input) => {
							const [entry, gPerKwh] = await Promise.all([
								logAgentUsage(agentUser, input),
								userGridIntensity(agentUser),
							]);
							return describeEntry(entry, gPerKwh);
						},
						footprint: async ({ days }) =>
							describeFootprint(await getFootprint(agentUser, days)),
						export: async ({ format, from, to }) => {
							const data = await exportUsage(agentUser, {
								from,
								to,
								limit: MAX_TOOL_ENTRIES,
							});
							return [describeExport(data), formatExport(data, format)];
						},
					});
					return reply
						? Response.json(reply)
						: new Response(null, { status: 202 });
				} catch (error) {
					return errorResponse(error);
				}
			},
		},
	},
});
