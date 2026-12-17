import type { CaptureResult, PostHog } from "posthog-js";

import type { Audience } from "#/lib/audience";
import { isServerErrorCopy } from "#/lib/server-error";
import { SITE_URL } from "#/lib/site";
import { stripQueryStrings } from "#/lib/url-privacy";

/** Public, write-only project key. It can only send events, not read them. */
export const POSTHOG_KEY = "phc_qaGKgKokPYtK4TmAnYFHsA9dG8ZnTpwaNBQawEiJMnKn";

/**
 * Events go to our own domain and are forwarded to PostHog's EU region by
 * src/server/posthog-proxy.ts, so the browser never talks to a third party.
 */
const PROXY_PATH = "/ingest";

/**
 * Events the site sends besides PostHog's own (pageviews, clicks, errors).
 * Each says only that something happened, never what was typed or logged.
 */
export type AnalyticsEvent =
	| "signed_up"
	| "signed_in"
	| "signed_out"
	| "account_deleted"
	| "usage_logged"
	| "usage_entry_deleted"
	| "usage_cleared"
	| "settings_saved"
	| "role_saved"
	| "api_token_created"
	| "api_token_revoked"
	| "github_disconnected"
	| "contact_message_sent";

/**
 * Class for elements that show who someone is or what they keep here: their
 * name and email, usage notes, token names, tokens and the prompts that hold
 * them. PostHog records no clicks, rage clicks or dead clicks on or inside
 * them. Signed-in tabs already send clicks without any text (setSignedIn), so
 * this is the second safeguard, and the one that holds if that changes.
 */
export const NO_CAPTURE = "ph-no-capture";

let client: Promise<PostHog> | undefined;

/** Whether this tab is signed in, kept up to date by setSignedIn. */
let audience: Audience = "visitor";

/**
 * Records whether this tab is signed in, so every event says whether it came
 * from someone signed in or a visitor. The root route calls it whenever the
 * session changes; signing in and out call it straight away, so the page they
 * go to next is counted right.
 *
 * Signed in, clicks are sent without the text of what was clicked: signed-in
 * pages show names, emails, notes and tokens, and a dead click on any of them
 * would carry it. Links still say where they go.
 */
export const setSignedIn = (signedIn: boolean): void => {
	audience = signedIn ? "signed_in" : "visitor";
	void client?.then((posthog) =>
		posthog.set_config({ mask_all_text: signedIn })
	);
};

/**
 * Last look at each event before it leaves the browser. Drops copies of errors
 * the Worker reports itself, with the stack the browser never sees, and strips
 * query strings from URLs. Campaign tags such as utm_source are kept as their
 * own properties. Adds the audience, unless track() already did, and the
 * release: the commit the site was built from (vite.config.ts), so errors and
 * numbers can be told apart by deploy.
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
	event.properties.audience ??= audience;
	event.properties.release = import.meta.env.VITE_RELEASE;
	return event;
};

/**
 * Starts PostHog in the browser (once). The library is loaded on demand so it
 * stays out of the server bundle and off the critical path.
 *
 * Besides pageviews and clicks it records errors, web vitals (how fast pages
 * load and respond) and dead clicks (clicks that changed nothing on the page).
 * Their code is bundled, as PostHog would otherwise fetch it from its servers.
 *
 * Privacy choices:
 * - cookieless: no cookies or browser storage, so no consent banner is needed
 *   (the project must have cookieless mode switched on in PostHog settings);
 * - no session replay, no surveys, no scripts fetched from PostHog;
 * - web vitals without attribution, which would name page elements;
 * - visitors are never identified, so events are not tied to an account. They
 *   only say whether the tab was signed in (their `audience` property);
 * - signed-in tabs send clicks without the clicked element's text, and
 *   elements marked NO_CAPTURE send nothing at all;
 * - URLs are sent without query strings, which can hold tokens.
 *
 * Runs only on the live site, like the Worker's reports
 * (src/server/error-reporting.ts). Local builds and preview deployments on
 * workers.dev send nothing, so testing them doesn't add to the visitor numbers
 * or the error list. Under `vite dev` errors show in the console, hot reloads
 * run files saved halfway through an edit, and some errors only happen in dev:
 * while the dev server restarts, Vite answers server function calls with a bare
 * 500 that has no content type, and TanStack throws "expected content-type
 * header to be set". None of it belongs with production's.
 */
export const initAnalytics = (): Promise<PostHog> | undefined => {
	if (
		typeof window === "undefined" ||
		import.meta.env.DEV ||
		window.location.origin !== SITE_URL
	) {
		return undefined;
	}
	client ??= Promise.all([
		import("posthog-js"),
		// Bundled, as PostHog would load these from its servers
		import("posthog-js/dist/exception-autocapture"),
		import("posthog-js/dist/web-vitals"),
		import("posthog-js/dist/dead-clicks-autocapture"),
	]).then(([{ default: posthog }]) => {
		posthog.init(POSTHOG_KEY, {
			api_host: PROXY_PATH,
			ui_host: "https://eu.posthog.com",
			defaults: "2026-01-30",
			cookieless_mode: "always",
			capture_exceptions: true,
			capture_performance: { web_vitals: true, web_vitals_attribution: false },
			capture_dead_clicks: true,
			mask_all_text: audience === "signed_in",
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

/**
 * Sends one of the site's own events. The audience is fixed now, as PostHog
 * may still be loading and signing out changes it straight after.
 */
export const track = (
	event: AnalyticsEvent,
	properties?: Record<string, string>
): void => {
	const stamped = { ...properties, audience };
	void initAnalytics()?.then((posthog) => posthog.capture(event, stamped));
};

/** Reports an error caught by a React error boundary (these never reach window.onerror). */
export const captureError = (thrown: unknown) => {
	void initAnalytics()?.then((posthog) => posthog.captureException(thrown));
};
