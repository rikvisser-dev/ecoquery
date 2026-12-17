import type { AnalyticsEvent } from "#/lib/analytics";

/** The query parameter a GitHub sign-in comes back with. */
const PARAM = "github";

/** What the page a GitHub sign-in comes back to should send. */
export type GitHubSignInEvent = Extract<
	AnalyticsEvent,
	"signed_in" | "signed_up"
>;

const EVENTS: readonly GitHubSignInEvent[] = ["signed_in", "signed_up"];

/**
 * Where Better Auth should send the browser after GitHub, marked with the
 * event that page should send. Signing in with GitHub leaves the site, so the
 * page that started it can't send the event itself. Better Auth picks the
 * address: `newUserCallbackURL` for a new account, `callbackURL` for an
 * existing one, so marking each tells a sign-up from a sign-in. The mark is
 * in the address only, so nothing is stored in the browser.
 */
export const withGitHubSignInEvent = (
	path: string,
	event: GitHubSignInEvent
): string => {
	// The base only parses the path; it never ends up in the result
	const url = new URL(path, "https://ecoquery.invalid");
	url.searchParams.set(PARAM, event);
	return `${url.pathname}${url.search}${url.hash}`;
};

/**
 * Reads the mark withGitHubSignInEvent left on an address. Returns the event,
 * if there is one, and the address without the mark, to replace it with.
 */
export const takeGitHubSignInEvent = (
	href: string
): { event: GitHubSignInEvent; rest: string } | undefined => {
	const url = new URL(href);
	const event = EVENTS.find((name) => name === url.searchParams.get(PARAM));
	if (!event) {
		return undefined;
	}
	url.searchParams.delete(PARAM);
	return { event, rest: `${url.pathname}${url.search}${url.hash}` };
};
