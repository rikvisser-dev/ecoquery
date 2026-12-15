import { describe, expect, it } from "vitest";

import { githubErrorMessage } from "./github-errors";
import { UNVERIFIED_EMAIL } from "./oauth-accounts";

describe(githubErrorMessage, () => {
	it("says nothing without an error", () => {
		expect(githubErrorMessage(undefined)).toBeUndefined();
		expect(githubErrorMessage("")).toBeUndefined();
	});

	it("explains a cancelled sign-in", () => {
		expect(githubErrorMessage("access_denied")).toContain("cancelled");
	});

	it("points owners of an existing account to Settings", () => {
		expect(githubErrorMessage("account_not_linked")).toContain(
			"Settings → Account"
		);
	});

	it("explains the server's own refusal of unverified email", () => {
		expect(githubErrorMessage(UNVERIFIED_EMAIL)).toContain("verified");
	});

	it.each(["state_mismatch", "please_restart_the_process", "constructor"])(
		"falls back to a general message for %s",
		(code) => {
			expect(githubErrorMessage(code)).toBe(
				"Something went wrong with GitHub. Try again."
			);
		}
	);
});
