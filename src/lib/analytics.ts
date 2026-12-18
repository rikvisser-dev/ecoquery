import type { CaptureResult, PostHog } from "posthog-js";

import type { Audience } from "#/lib/audience";
import { isServerErrorCopy } from "#/lib/server-error";
import { SITE_URL } from "#/lib/site";
import { stripQueryStrings, withoutQuery } from "#/lib/url-privacy";

/** Public, write-only project key. It can only send events, not read them. */
export const POSTHOG_KEY = "phc_qaGKgKokPYtK4TmAnYFHsA9dG8ZnTpwaNBQawEiJMnKn";

/**
 * Events go to our own domain and are forwarded to PostHog's EU region by
 * src/server/posthog-proxy.ts, so the browser never talks to a third party.
 */
const PROXY_PATH = "/ingest";

/**
 * Events the site sends besides PostHog's own (pageviews, clicks, errors).
 * Their properties are choices picked from a list (a kind, a tool, a step),
 * never text someone typed: no notes, names of tokens or messages.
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
	| "contact_message_sent"
	| "analytics_anonymity_saved"
	| "setup_step_viewed"
	| "setup_copied"
	| "dataset_downloaded"
	| "shared";

/** What an event may say: picked values and counts, never typed text. */
export type EventProperties = Record<string, string | number | boolean>;

/**
 * Who is signed in, as PostHog is told about them. Unless they keep their
 * analytics anonymous (Settings → Privacy), PostHog gets their account id,
 * name and email, and every event from then on is tied to them.
 */
export interface AnalyticsPerson {
	id: string;
	name: string;
	email: string;
	/** ISO date the account was made */
	createdAt: string;
	analyticsAnonymous: boolean;
}

/**
 * Class for elements that show who someone is or what they keep here: their
 * name and email, usage notes, token names, tokens and the prompts that hold
 * them. PostHog records no clicks, rage clicks or dead clicks on or inside
 * them. Signed-in tabs already send clicks without any text (setPerson), so
 * this is the second safeguard, and the one that holds if that changes.
 */
export const NO_CAPTURE = "ph-no-capture";

let client: Promise<PostHog> | undefined;

/** Whether this tab is signed in, kept up to date by setPerson. */
let audience: Audience = "visitor";

/** Who is signed in, kept up to date by setPerson. */
let person: AnalyticsPerson | null = null;

/** Shared with replaceAll only, which starts every search from the beginning */
const NON_SPACE = /\S/gu;

/**
 * Text replays show of an element: the text itself for visitors, stars once
 * signed in, so a recording of a signed-in page holds no names, emails, notes
 * or tokens. Checked as each change is recorded, so the switch at sign-in
 * covers the pages that follow.
 */
export const maskReplayText = (text: string): string =>
	audience === "signed_in" ? text.replaceAll(NON_SPACE, "*") : text;

/**
 * Says who this tab belongs to: a reset keeps the visitor's choice about
 * recordings, which PostHog would otherwise forget along with the person.
 */
const forgetPerson = (posthog: PostHog): void => {
	const choice = posthog.get_explicit_consent_status();
	posthog.reset();
	if (choice === "granted") {
		posthog.opt_in_capturing({ captureEventName: false });
	} else if (choice === "denied") {
		posthog.opt_out_capturing();
	}
};

/** Brings PostHog in step with whoever is signed in now. */
const applyPerson = (posthog: PostHog): void => {
	posthog.set_config({ mask_all_text: audience === "signed_in" });
	if (person && !person.analyticsAnonymous) {
		// identify() only sends something when the id or these properties change
		posthog.identify(
			person.id,
			{ name: person.name, email: person.email },
			{ signed_up_at: person.createdAt }
		);
		return;
	}
	if (posthog._isIdentified()) {
		forgetPerson(posthog);
	}
};

/**
 * Records who this tab is signed in as, or null when signed out. The root
 * route calls it whenever the session changes; signing in and out call it
 * straight away, so the page they go to next is counted right.
 *
 * Signed in, PostHog is told who they are (unless they keep their analytics
 * anonymous), and from then on events are tied to their account. Signing out,
 * or making analytics anonymous, forgets them in this browser.
 *
 * Signed in, clicks are sent without the text of what was clicked: signed-in
 * pages show names, emails, notes and tokens, and a dead click on any of them
 * would carry it. Links still say where they go.
 */
export const setPerson = (next: AnalyticsPerson | null): void => {
	person = next;
	audience = next ? "signed_in" : "visitor";
	void client?.then(applyPerson);
};

/** The person fields of a user as Better Auth or getSession returns them. */
export const analyticsPerson = (user: {
	id: string;
	name: string;
	email: string;
	createdAt: Date | string;
	analyticsAnonymous?: boolean | null;
}): AnalyticsPerson => ({
	id: user.id,
	name: user.name,
	email: user.email,
	createdAt: new Date(user.createdAt).toISOString(),
	analyticsAnonymous: user.analyticsAnonymous === true,
});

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
 * Loads the recorder, which PostHog would fetch from its servers, then starts
 * recording, if the project has recordings on. Only for browsers that allowed
 * them: it's the biggest part of PostHog, and nobody else needs it.
 */
const startRecordings = async (posthog: PostHog): Promise<void> => {
	await import("posthog-js/dist/posthog-recorder");
	posthog.startSessionRecording();
};

/**
 * Starts PostHog in the browser (once). The library is loaded on demand so it
 * stays out of the server bundle and off the critical path.
 *
 * Besides pageviews and clicks it records errors, web vitals (how fast pages
 * load and respond), dead clicks (clicks that changed nothing on the page),
 * heatmaps (where people click and scroll, by position) and, for people who
 * allow it, session recordings. Their code is bundled, as PostHog would
 * otherwise fetch it from its servers; the recorder only loads for those who
 * allowed recordings (startRecordings).
 *
 * Privacy choices:
 * - cookieless until someone allows recordings (RecordingsChoice): no cookies
 *   or browser storage, so nobody is asked before the first page. Allowing
 *   them stores PostHog's ids in a cookie and local storage; declining stores
 *   only that choice;
 * - recordings mask every input, and once signed in every piece of text too
 *   (maskReplayText). Elements marked NO_CAPTURE are left out entirely;
 * - signed-in people are identified by account id, with their name and email,
 *   unless they keep their analytics anonymous (setPerson);
 * - no surveys, no feature flags and no scripts fetched from PostHog. The
 *   /flags request would also send the first page's full URL, which
 *   before_send never sees. Settings such as whether recordings are on come
 *   from PostHog's remote config, which only names the project;
 * - web vitals without attribution, which would name page elements;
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
			// Cookieless until someone allows recordings. Until they answer they
			// count as declined, so their visits are still counted.
			cookieless_mode: "on_reject",
			opt_out_capturing_by_default: true,
			capture_exceptions: true,
			capture_performance: { web_vitals: true, web_vitals_attribution: false },
			capture_dead_clicks: true,
			capture_heatmaps: true,
			mask_all_text: audience === "signed_in",
			// Off until the recorder has loaded, for those who allowed it
			disable_session_recording: true,
			session_recording: {
				maskAllInputs: true,
				maskTextSelector: "*",
				maskTextFn: maskReplayText,
				blockClass: NO_CAPTURE,
				// before_send strips the recording's own URLs; these are the
				// requests the page made, recorded alongside
				maskCapturedNetworkRequestFn: (request) => ({
					...request,
					name: withoutQuery(request.name),
				}),
			},
			disable_surveys: true,
			disable_external_dependency_loading: true,
			// No feature flags: the /flags request would also send the first
			// page's full URL, which before_send never sees. Remote config, which
			// says whether recordings are on, still loads.
			advanced_disable_feature_flags: true,
			advanced_disable_feature_flags_on_first_load: true,
			before_send: beforeSend,
		});
		applyPerson(posthog);
		if (posthog.get_explicit_consent_status() === "granted") {
			void startRecordings(posthog);
		}
		return posthog;
	});
	return client;
};

/**
 * Whether this browser has said yes or no to session recordings, or
 * "pending" before it has. Undefined where analytics doesn't run.
 */
export const recordingsChoice = async (): Promise<
	"granted" | "denied" | "pending" | undefined
> => {
	const posthog = await initAnalytics();
	return posthog?.get_explicit_consent_status();
};

/**
 * Saves this browser's answer about session recordings. Yes lets PostHog keep
 * its ids in a cookie and local storage, and record; no keeps it cookieless.
 */
export const chooseRecordings = async (allow: boolean): Promise<void> => {
	const posthog = await initAnalytics();
	if (!posthog) {
		return;
	}
	if (allow) {
		posthog.opt_in_capturing({ captureEventName: "recordings_allowed" });
	} else {
		posthog.stopSessionRecording();
		posthog.opt_out_capturing();
	}
	// Identity lives in memory while cookieless; reapply it to the new mode
	applyPerson(posthog);
	if (allow) {
		await startRecordings(posthog);
	}
};

/**
 * Sends one of the site's own events. The audience is fixed now, as PostHog
 * may still be loading and signing out changes it straight after.
 */
export const track = (
	event: AnalyticsEvent,
	properties?: EventProperties
): void => {
	const stamped = { ...properties, audience };
	void initAnalytics()?.then((posthog) => posthog.capture(event, stamped));
};

/** Reports an error caught by a React error boundary (these never reach window.onerror). */
export const captureError = (thrown: unknown) => {
	void initAnalytics()?.then((posthog) => posthog.captureException(thrown));
};
