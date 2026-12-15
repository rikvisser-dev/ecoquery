/*
 * Rules for accounts that sign in through GitHub, kept apart from
 * src/lib/auth.ts so they can be tested without the Worker.
 */

/** The `error` a refused sign-up sends back to the sign-in page. */
export const UNVERIFIED_EMAIL = "email_not_verified";

/** The parts of Better Auth's `user.validateUserInfo` arguments these rules read. */
interface IncomingUser {
	user: { emailVerified?: boolean | null };
	source: { action: string; method: string };
}

/**
 * Turns away a new account from GitHub when GitHub hasn't verified its email
 * address. Otherwise someone could open an account under another person's
 * address, and when that person later reset "their" password, they would
 * share the account with a stranger who can also sign in to it.
 */
export const refuseUnverifiedEmail = ({
	user,
	source,
}: IncomingUser): { error: string; errorDescription: string } | undefined => {
	const isNewOAuthAccount =
		source.method === "oauth" && source.action === "create-user";
	if (!isNewOAuthAccount || user.emailVerified === true) {
		return undefined;
	}
	return {
		error: UNVERIFIED_EMAIL,
		errorDescription: "The email address on the GitHub account isn't verified.",
	};
};

/**
 * Written over the tokens GitHub hands out at sign-in. The site asks GitHub
 * who someone is once, while they sign in, and never calls it again, so it
 * keeps nothing that could.
 */
export const NO_PROVIDER_TOKENS = {
	accessToken: null,
	refreshToken: null,
	idToken: null,
	accessTokenExpiresAt: null,
	refreshTokenExpiresAt: null,
} as const;
