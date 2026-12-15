/*
 * When signing in with GitHub, or connecting it in Settings, goes wrong,
 * Better Auth sends the browser back with `?error=<code>`. These say what
 * happened in words, and what to do about it.
 */

import { UNVERIFIED_EMAIL } from "./oauth-accounts";

const FALLBACK = "Something went wrong with GitHub. Try again.";

const MESSAGES = new Map<string, string>([
	["access_denied", "You cancelled on GitHub, so nothing changed."],
	[
		"account_not_linked",
		"An EcoQuery account already uses the email address on your GitHub account. Sign in to it the way you did before, then connect GitHub under Settings → Account.",
	],
	[
		UNVERIFIED_EMAIL,
		"GitHub hasn't verified the email address on your account. Verify it on GitHub, then try again.",
	],
	[
		"email_not_found",
		"GitHub didn't share an email address. Add one to your GitHub account, then try again.",
	],
	[
		"email_does_not_match",
		"GitHub gave a different email address from this account's. On GitHub, make this account's address your public email (or your primary one, if you show none), then try again.",
	],
	[
		"account_already_linked_to_different_user",
		"That GitHub account is connected to another EcoQuery account already.",
	],
	[
		"unable_to_link_account",
		"Could not connect GitHub. Check that GitHub has verified your email address, then try again.",
	],
]);

/** What a returned `error` code means, or undefined when there is none. */
export const githubErrorMessage = (
	code: string | undefined
): string | undefined => {
	if (!code) {
		return undefined;
	}
	return MESSAGES.get(code) ?? FALLBACK;
};
