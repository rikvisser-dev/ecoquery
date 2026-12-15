import { describe, expect, it } from "vitest";

import { refuseUnverifiedEmail, UNVERIFIED_EMAIL } from "./oauth-accounts";

const oauth = (action: string) => ({ action, method: "oauth" });

describe(refuseUnverifiedEmail, () => {
	it("lets in a new GitHub account whose email GitHub verified", () => {
		expect(
			refuseUnverifiedEmail({
				user: { emailVerified: true },
				source: oauth("create-user"),
			})
		).toBeUndefined();
	});

	it.each([false, null, undefined])(
		"turns away a new GitHub account whose email GitHub hasn't verified (%s)",
		(emailVerified) => {
			expect(
				refuseUnverifiedEmail({
					user: { emailVerified },
					source: oauth("create-user"),
				})
			).toMatchObject({ error: UNVERIFIED_EMAIL });
		}
	);

	it("leaves email and password sign-ups alone, which never verify email", () => {
		expect(
			refuseUnverifiedEmail({
				user: { emailVerified: false },
				source: { action: "create-user", method: "email-password" },
			})
		).toBeUndefined();
	});

	it("leaves existing GitHub accounts signing in alone", () => {
		expect(
			refuseUnverifiedEmail({
				user: { emailVerified: false },
				source: oauth("sign-in"),
			})
		).toBeUndefined();
	});
});
