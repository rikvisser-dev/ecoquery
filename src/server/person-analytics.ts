/**
 * Events the Worker sends about what someone's agents and the CLI do with
 * their API token: usage logged and chat exports imported or removed. Tied to
 * the account like the browser's events (src/lib/analytics.ts), unless its
 * owner keeps their analytics anonymous.
 *
 * Only for the server's own routes: the browser never imports this module.
 */
import { waitUntil } from "cloudflare:workers";

import type { EventProperties } from "#/lib/analytics";
import { POSTHOG_KEY } from "#/lib/analytics";
import { SITE_URL } from "#/lib/site";
import type { AgentUser } from "#/server/agent";
import { POSTHOG_API_HOST } from "#/server/posthog-proxy";

/** Events sent from the Worker on someone's behalf. */
export type PersonEvent =
	| "usage_logged"
	| "chat_imported"
	| "chat_import_removed";

/** How the request came in: the HTTP API (the CLI's hooks) or MCP. */
export type AgentChannel = "api" | "mcp";

/**
 * Who an event from `agentUser` is about: their account id, or, if they keep
 * their analytics anonymous, a fresh id with no person profile, like the
 * browser's anonymous events.
 */
export const personFor = (
	agentUser: Pick<AgentUser, "userId" | "analyticsAnonymous">
): { distinctId: string; anonymous: boolean } =>
	agentUser.analyticsAnonymous
		? { distinctId: crypto.randomUUID(), anonymous: true }
		: { distinctId: agentUser.userId, anonymous: false };

/**
 * Sends one event after the response. Skipped under `vite dev` and off the
 * live site, like the Worker's error reports (src/server/error-reporting.ts).
 */
export const capturePersonEvent = (
	request: Request,
	agentUser: AgentUser,
	event: PersonEvent,
	properties: EventProperties
): void => {
	if (import.meta.env.DEV || new URL(request.url).origin !== SITE_URL) {
		return;
	}
	const { distinctId, anonymous } = personFor(agentUser);
	const send = async () => {
		try {
			const { PostHog } = await import("posthog-node");
			const posthog = new PostHog(POSTHOG_KEY, {
				host: `https://${POSTHOG_API_HOST}`,
				flushAt: 1,
				flushInterval: 0,
				// Events come from the Worker, so PostHog would locate Cloudflare
				disableGeoip: true,
			});
			try {
				posthog.capture({
					distinctId,
					event,
					properties: {
						...properties,
						audience: "agent",
						release: import.meta.env.VITE_RELEASE,
						...(anonymous ? { $process_person_profile: false } : {}),
					},
				});
			} finally {
				await posthog.shutdown();
			}
		} catch (error) {
			console.error("Analytics failed", error);
		}
	};
	waitUntil(send());
};
