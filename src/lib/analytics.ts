import type { PostHog } from "posthog-js";

/** Public, write-only project key. It can only send events, not read them. */
const POSTHOG_KEY = "phc_qaGKgKokPYtK4TmAnYFHsA9dG8ZnTpwaNBQawEiJMnKn";

/**
 * Events go to our own domain and are forwarded to PostHog's EU region by
 * src/routes/ingest.$.ts, so the browser never talks to a third party.
 */
const PROXY_PATH = "/ingest";

let client: Promise<PostHog> | undefined;

/**
 * Starts PostHog in the browser (once). The library is loaded on demand so it
 * stays out of the server bundle and off the critical path.
 *
 * Privacy choices:
 * - cookieless: no cookies or browser storage, so no consent banner is needed
 *   (the project must have cookieless mode switched on in PostHog settings);
 * - no session replay, no surveys, no scripts fetched from PostHog;
 * - visitors are never identified, so events are not tied to an account.
 */
export function initAnalytics(): Promise<PostHog> | undefined {
	if (typeof window === "undefined") {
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
		});
		return posthog;
	});
	return client;
}

/** Reports an error caught by a React error boundary (these never reach window.onerror). */
export function captureError(error: unknown) {
	void initAnalytics()?.then((posthog) => posthog.captureException(error));
}
