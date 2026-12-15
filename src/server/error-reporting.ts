import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "cloudflare:workers";

import { POSTHOG_KEY } from "#/lib/analytics";
import type { Audience } from "#/lib/audience";
import { requestAudience } from "#/lib/audience";
import { isReportable } from "#/lib/expected-error";
import { POSTHOG_API_HOST } from "#/server/posthog-proxy";

/** Errors already sent, so one that passes several hooks is reported once. */
const reported = new WeakSet<Error>();

interface RequestProperties {
	/** The page or endpoint, without the query string, which can hold tokens. */
	$current_url?: string;
	/** Who sent the request, as on the browser's events (src/lib/audience.ts). */
	audience?: Audience;
}

/** What the report says about the request the error happened in, if any. */
const requestProperties = (): RequestProperties => {
	try {
		const request = getRequest();
		const { origin, pathname } = new URL(request.url);
		return {
			$current_url: `${origin}${pathname}`,
			audience: requestAudience(request.headers),
		};
	} catch {
		// Not inside a request
		return {};
	}
};

/**
 * Reports an error the Worker ran into to PostHog's EU region, with its real
 * stack. Anonymous like the browser's events: no person profile and no IP
 * lookup. Sent after the response through waitUntil, so it never slows a
 * request. Skipped under `vite dev`, where errors show in the terminal.
 */
export const reportServerError = (error: unknown): void => {
	if (!isReportable(error) || reported.has(error)) {
		return;
	}
	reported.add(error);
	if (import.meta.env.DEV) {
		return;
	}
	// Read now, while the request is still in scope
	const properties = requestProperties();
	const send = async () => {
		// Loaded on first use: about 500 kB the Worker needn't parse at startup
		const { PostHog } = await import("posthog-node");
		// One client per report, as PostHog advises for Workers: nothing is shared
		// between requests, and the event is sent at once instead of batched.
		const posthog = new PostHog(POSTHOG_KEY, {
			host: `https://${POSTHOG_API_HOST}`,
			flushAt: 1,
			flushInterval: 0,
			disableGeoip: true,
		});
		try {
			await posthog.captureExceptionImmediate(error, { properties });
		} finally {
			await posthog.shutdown();
		}
	};
	waitUntil(send());
};
