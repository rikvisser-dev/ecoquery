import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "cloudflare:workers";

import { POSTHOG_KEY } from "#/lib/analytics";
import type { Audience } from "#/lib/audience";
import { requestAudience } from "#/lib/audience";
import { isReportable } from "#/lib/expected-error";
import { SITE_URL } from "#/lib/site";
import { POSTHOG_API_HOST } from "#/server/posthog-proxy";

/** Errors already sent, so one that passes several hooks is reported once. */
const reported = new WeakSet<Error>();

interface ReportProperties {
	/** The page or endpoint, without the query string, which can hold tokens. */
	$current_url?: string;
	/** Who sent the request, as on the browser's events (src/lib/audience.ts). */
	audience?: Audience;
	/** The commit the Worker was built from, as on the browser's events. */
	release: string;
}

/** What the report says about the request the error happened in, if any. */
const reportProperties = (): ReportProperties => {
	const release = import.meta.env.VITE_RELEASE;
	try {
		const request = getRequest();
		const { origin, pathname } = new URL(request.url);
		return {
			$current_url: `${origin}${pathname}`,
			audience: requestAudience(request.headers),
			release,
		};
	} catch {
		// Not inside a request
		return { release };
	}
};

/**
 * Whether an error happened on the live site. Local builds and preview
 * deployments on workers.dev keep theirs out of production's error list, as
 * the browser does (src/lib/analytics.ts). Errors outside a request are
 * reported wherever they happen.
 */
const onLiveSite = ({ $current_url: url }: ReportProperties): boolean =>
	url === undefined || url.startsWith(`${SITE_URL}/`);

/**
 * Reports an error the Worker ran into to PostHog's EU region, with its real
 * stack. Anonymous like the browser's events: no person profile and no IP
 * lookup. Sent after the response through waitUntil, so it never slows a
 * request. Skipped under `vite dev`, where errors show in the terminal, and
 * off the live site.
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
	const properties = reportProperties();
	if (!onLiveSite(properties)) {
		return;
	}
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
