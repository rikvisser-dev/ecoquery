import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "cloudflare:workers";

import { POSTHOG_KEY } from "#/lib/analytics";
import { isReportable } from "#/lib/expected-error";
import { POSTHOG_API_HOST } from "#/server/posthog-proxy";

/** Errors already sent, so one that passes several hooks is reported once. */
const reported = new WeakSet<Error>();

/** The page or endpoint, without the query string, which can hold tokens. */
const currentUrl = (): string | undefined => {
	try {
		const { origin, pathname } = new URL(getRequest().url);
		return `${origin}${pathname}`;
	} catch {
		// Not inside a request
		return undefined;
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
	const properties = { $current_url: currentUrl() };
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
