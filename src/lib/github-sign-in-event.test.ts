import { describe, expect, it } from "vitest";

import {
	takeGitHubSignInEvent,
	withGitHubSignInEvent,
} from "./github-sign-in-event";

const SITE = "https://ecoquery.eu";

describe("GitHub sign-in event", () => {
	it("marks where a new and an existing account come back to", () => {
		expect(withGitHubSignInEvent("/welcome", "signed_up")).toBe(
			"/welcome?github=signed_up"
		);
		expect(withGitHubSignInEvent("/dashboard", "signed_in")).toBe(
			"/dashboard?github=signed_in"
		);
	});

	it("keeps the query a sign-in returns to", () => {
		const path = withGitHubSignInEvent(
			"/settings?next=delete-account",
			"signed_in"
		);
		expect(path).toBe("/settings?next=delete-account&github=signed_in");
		expect(takeGitHubSignInEvent(`${SITE}${path}`)).toStrictEqual({
			event: "signed_in",
			rest: "/settings?next=delete-account",
		});
	});

	it("reads the event back and takes the mark off the address", () => {
		expect(
			takeGitHubSignInEvent(`${SITE}/welcome?github=signed_up`)
		).toStrictEqual({ event: "signed_up", rest: "/welcome" });
	});

	it("ignores addresses without a mark, or with one it doesn't know", () => {
		expect(takeGitHubSignInEvent(`${SITE}/dashboard`)).toBeUndefined();
		expect(
			takeGitHubSignInEvent(`${SITE}/dashboard?github=account_deleted`)
		).toBeUndefined();
	});
});
