/**
 * PostHog MCP Analytics for the /mcp endpoint: which tools agents list and
 * call, how long calls take and why they fail, and which agent apps connect.
 * https://posthog.com/docs/mcp-analytics
 *
 * Like the site's other analytics (src/lib/analytics.ts):
 * - tied to the token's owner by account id, unless they keep their
 *   analytics anonymous: then events have no distinct id and no person;
 * - never the tools' arguments or results, which hold the user's usage;
 * - the tools are listed as they are. The SDK's extra arguments (context,
 *   llm_model, conversation_id) are left out: they would ask the agent what
 *   the user is working on.
 *
 * Calls are grouped into sessions by a token the client sends back in the
 * Mcp-Session-Id header. Minted at initialize, it holds a random session id
 * and the client's name and version, as the client gave them.
 */
import type { PostHogMCP } from "@posthog/mcp";
import { waitUntil } from "cloudflare:workers";
import { ZodError } from "zod";

import { POSTHOG_KEY } from "#/lib/analytics";
import { ExpectedError } from "#/lib/expected-error";
import type { McpObserver } from "#/lib/mcp";
import { SERVER_INFO } from "#/lib/mcp";
import type { AgentUser } from "#/server/agent";
import { ApiError } from "#/server/agent";
import { reportServerError } from "#/server/error-reporting";
import { POSTHOG_API_HOST } from "#/server/posthog-proxy";

/** Loaded on first use, like posthog-node in src/server/error-reporting.ts. */
const loadSdk = () => import("@posthog/mcp");
type Sdk = Awaited<ReturnType<typeof loadSdk>>;

const SESSION_HEADER = "mcp-session-id";
const HTTP_TOO_MANY_REQUESTS = 429;

/** A short label for why a call failed, sent as `$mcp_error_type`. */
const errorType = (error: unknown): string | undefined => {
	if (error instanceof ZodError) {
		return "validation";
	}
	if (error instanceof ApiError) {
		return error.status === HTTP_TOO_MANY_REQUESTS ? "rate_limited" : "request";
	}
	return undefined;
};

/**
 * Whether a failure is a bug, to send with its stack to Error Tracking. Bad
 * arguments and rate limits are the agent's to fix: their calls only say they
 * failed, with the message the agent got.
 */
const isBug = (error: unknown): error is Error =>
	error instanceof Error &&
	!(error instanceof ZodError) &&
	!(error instanceof ApiError) &&
	!(error instanceof ExpectedError);

/**
 * Sends an event after the response, with a client of its own, as PostHog
 * advises for Workers. Skipped under `vite dev`, like the other analytics.
 */
const send = (
	capture: (posthog: PostHogMCP, sdk: Sdk) => void,
	{ withBug = false } = {}
): void => {
	if (import.meta.env.DEV) {
		return;
	}
	const sending = async () => {
		try {
			const sdk = await loadSdk();
			const posthog = new sdk.PostHogMCP(POSTHOG_KEY, {
				host: `https://${POSTHOG_API_HOST}`,
				// Nothing goes until shutdown, which sends it all in one request
				flushInterval: 0,
				// Events come from the Worker, so PostHog would locate Cloudflare
				disableGeoip: true,
				// Only a bug becomes an $exception. Left unset rather than true, which
				// would also make posthog-node catch uncaught errors Worker-wide.
				...(withBug ? {} : { enableExceptionAutocapture: false }),
			});
			try {
				capture(posthog, sdk);
			} finally {
				await posthog.shutdown();
			}
		} catch (error) {
			console.error("MCP analytics failed", error);
		}
	};
	waitUntil(sending());
};

export interface McpAnalytics {
	observer: McpObserver;
	/** After an initialize: the session token, to send back as Mcp-Session-Id. */
	replyHeaders: () => Promise<Record<string, string> | undefined>;
}

/**
 * Analytics for one request to /mcp, tied to the token's owner unless they
 * keep their analytics anonymous (src/server/person-analytics.ts).
 */
export const mcpAnalytics = (
	request: Request,
	agentUser: AgentUser
): McpAnalytics => {
	const { headers } = request;
	// Without a distinct id the SDK sends personless events, as before
	const distinctId = agentUser.analyticsAnonymous
		? undefined
		: agentUser.userId;
	const token = headers.get(SESSION_HEADER) ?? undefined;
	const agentApp = {
		clientUserAgent: headers.get("user-agent") ?? undefined,
		vendorClient: headers.get("x-anthropic-client") ?? undefined,
	};
	const serverProperties = {
		// As on the Worker's error reports (src/lib/audience.ts)
		audience: "agent",
		$mcp_server_name: SERVER_INFO.name,
		$mcp_server_version: SERVER_INFO.version,
	};

	/** The session, client and protocol version, from the client's token. */
	const session = (posthog: PostHogMCP, sdk: Sdk) => {
		const decoded = sdk.decodeSessionId(token);
		const client: Record<string, string> = {};
		if (decoded?.clientName) {
			client.$mcp_client_name = decoded.clientName;
		}
		if (decoded?.clientVersion) {
			client.$mcp_client_version = decoded.clientVersion;
		}
		return {
			...agentApp,
			...posthog.resolveSession({ sessionId: token }),
			distinctId,
			protocolVersion:
				headers.get("mcp-protocol-version") ?? decoded?.protocolVersion,
			properties: { ...serverProperties, ...client },
		};
	};

	let minted: Promise<string> | undefined;

	const observer: McpObserver = {
		initialized: ({ client, protocolVersion }) => {
			minted = (async () => {
				const { encodeSessionId, newSessionId } = await loadSdk();
				const sessionId = newSessionId();
				send((posthog) =>
					posthog.captureInitialize({
						...agentApp,
						distinctId,
						properties: serverProperties,
						sessionId,
						sessionSource: "transport",
						clientName: client.name,
						clientVersion: client.version,
						protocolVersion,
					})
				);
				return encodeSessionId({
					sessionId,
					clientName: client.name,
					clientVersion: client.version,
					protocolVersion,
				});
			})();
		},
		listedTools: (toolNames) =>
			send((posthog, sdk) =>
				posthog.captureToolsList({ ...session(posthog, sdk), toolNames })
			),
		calledUnknownTool: (toolName) =>
			send((posthog, sdk) =>
				posthog.captureUnknownTool({ ...session(posthog, sdk), toolName })
			),
		calledTool: ({ name, durationMs, failure }) => {
			const bug = failure && isBug(failure.error) ? failure.error : undefined;
			send(
				(posthog, sdk) =>
					posthog.captureToolCall({
						...session(posthog, sdk),
						toolName: name,
						durationMs,
						isError: failure !== undefined,
						// A bug keeps its stack; anything else, the message the agent got
						error: bug ?? failure?.message,
						errorType: failure && errorType(failure.error),
					}),
				{ withBug: bug !== undefined }
			);
		},
	};

	return {
		observer,
		replyHeaders: async () => {
			if (!minted) {
				return;
			}
			try {
				return { [SESSION_HEADER]: await minted };
			} catch (error) {
				// The handshake works without it, with a session per request
				reportServerError(error);
			}
		},
	};
};
