import { getSessionCookie } from "better-auth/cookies";

/**
 * Who an analytics event or error report comes from, sent as its `audience`
 * property so PostHog can tell them apart:
 * - `signed_in`: someone signed in to an account;
 * - `visitor`: someone browsing without an account;
 * - `agent`: an agent or the CLI calling the API with a token. Only the
 *   Worker's error reports use it; agents don't run the browser code.
 */
export type Audience = "signed_in" | "visitor" | "agent";

/**
 * The audience of a request the Worker handles. Only checks whether a session
 * cookie is there, without a database read, so a session that was revoked
 * elsewhere still counts as signed in until its cookie expires.
 */
export const requestAudience = (headers: Headers): Audience => {
	// Browsers never send one; API tokens go in it (src/server/agent.ts)
	if (headers.has("authorization")) {
		return "agent";
	}
	return getSessionCookie(headers) ? "signed_in" : "visitor";
};
