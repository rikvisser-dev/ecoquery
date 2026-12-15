import type { CaptureResult, PostHog } from "posthog-js";

import { isServerErrorCopy } from "#/lib/server-error";
import { stripQueryStrings } from "#/lib/url-privacy";

/** Public, write-only project key. It can only send events, not read them. */
export const POSTHOG_KEY = "phc_qaGKgKokPYtK4TmAnYFHsA9dG8ZnTpwaNBQawEiJMnKn";

/**
 * Events go to our own domain and are forwarded to PostHog's EU region by
 * src/routes/ingest.$.ts, so the browser never talks to a third party.
 */
const PROXY_PATH = "/ingest";

let client: Promise<PostHog> | undefined;

/**
 * Last look at each event before it leaves the browser. Drops copies of errors
 * the Worker reports itself, with the stack the browser never sees, and strips
 * query strings from URLs. Campaign tags such as utm_source are kept as their
 * own properties.
 */
const beforeSend = (event: CaptureResult | null): CaptureResult | null => {
	if (!event || isServerErrorCopy(event)) {
		return null;
	}
	for (const properties of [event.properties, event.$set, event.$set_once]) {
		if (properties) {
			stripQueryStrings(properties);
		}
	}
	return event;
};

/**
 * Starts PostHog in the browser (once). The library is loaded on demand so it
 * stays out of the server bundle and off the critical path.
 *
 * Skipped under `vite dev`, like the Worker's error reports. Errors there show
 * in the browser console, and hot reloads run files saved halfway through an
 * edit, whose errors would land in the same PostHog project as production's.
 *
 * Privacy choices:
 * - cookieless: no cookies or browser storage, so no consent banner is needed
 *   (the project must have cookieless mode switched on in PostHog settings);
 * - no session replay, no surveys, no scripts fetched from PostHog;
 * - visitors are never identified, so events are not tied to an account;
 * - URLs are sent without query strings, which can hold tokens.
 *
 * Skipped under `vite dev`, like the Worker's reports
 * (src/server/error-reporting.ts). Errors there show in the console, and some
 * only happen in dev: while the dev server restarts, Vite answers server
 * function calls with a bare 500 that has no content type, and TanStack throws
 * "expected content-type header to be set".
 */
export const initAnalytics = (): Promise<PostHog> | undefined => {
	if (typeof window === "undefined" || import.meta.env.DEV) {
		return undefined;
	}
	client ??= Promise.all([
		import("posthog-js"),
		// Bundled so error tracking works without fetching scripts from PostHog
		import("posthog-js/dist/exception-autocapture"),
	]).then(([{ default: posthog }]) => {
		posthog.init(POSTHOG_KEY, {
			api_host: PROXY_PATH,
			ui_host: "https://eu.posthog.com",
			defaults: "2026-01-30",
			cookieless_mode: "always",
			capture_exceptions: true,
			disable_session_recording: true,
			disable_surveys: true,
			disable_external_dependency_loading: true,
			// No feature flags here. The /flags request would also send the first
			// page's full URL, which before_send never sees.
			advanced_disable_flags: true,
			before_send: beforeSend,
		});
		return posthog;
	});
	return client;
};

/** Reports an error caught by a React error boundary (these never reach window.onerror). */
export const captureError = (thrown: unknown) => {
	void initAnalytics()?.then((posthog) => posthog.captureException(thrown));
};
