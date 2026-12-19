import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
	SIGN_SENTENCE,
	commentFor,
	contributorsOf,
	isRecheckComment,
	isSignComment,
	statusFor,
	unsignedPeople,
	withSignature,
} from "./cla.mjs";

const user = (id, login, type = "User") => ({ id, login, type });
const commit = (sha, author, name = "Someone") => ({
	author,
	commit: { author: { name } },
	sha,
});

describe(isSignComment, () => {
	it("accepts the sentence with other spacing, case or no full stop", () => {
		expect(isSignComment(SIGN_SENTENCE)).toBeTruthy();
		expect(
			isSignComment(
				"  i have read the EcoQuery Contributor Licence Agreement\nand I agree to it  "
			)
		).toBeTruthy();
	});

	it("refuses anything else", () => {
		expect(isSignComment(`${SIGN_SENTENCE} But not section 3.`)).toBeFalsy();
		expect(isSignComment(`> ${SIGN_SENTENCE}`)).toBeFalsy();
		expect(isSignComment("")).toBeFalsy();
		expect(isSignComment(null)).toBeFalsy();
	});
});

describe(isRecheckComment, () => {
	it("matches recheck alone", () => {
		expect(isRecheckComment(" Recheck ")).toBeTruthy();
		expect(isRecheckComment("please recheck")).toBeFalsy();
	});
});

describe(contributorsOf, () => {
	it("lists the author and commit authors once each, without bots or the team", () => {
		const alice = user(1, "alice");
		const bob = user(2, "bob");
		const { people, unlinked } = contributorsOf({ user: alice }, [
			commit("a1", alice),
			commit("b1", bob),
			commit("b2", bob),
			commit("d1", user(3, "dependabot[bot]", "Bot")),
			commit("r1", user(4, "rikvisser-dev")),
		]);
		expect(people).toStrictEqual([
			{ id: 1, login: "alice" },
			{ id: 2, login: "bob" },
		]);
		expect(unlinked).toStrictEqual([]);
	});

	it("returns commits whose author has no GitHub account separately", () => {
		const { unlinked } = contributorsOf({ user: user(1, "alice") }, [
			commit("abcdef123", null, "Carol"),
		]);
		expect(unlinked).toStrictEqual([{ name: "Carol", sha: "abcdef123" }]);
	});

	it("asks nobody to sign a Dependabot pull request", () => {
		const bot = user(3, "dependabot[bot]", "Bot");
		expect(
			contributorsOf({ user: bot }, [commit("d1", bot)]).people
		).toStrictEqual([]);
	});
});

describe(unsignedPeople, () => {
	it("matches signatures by account id, so a renamed account stays signed", () => {
		const people = [
			{ id: 1, login: "alice-renamed" },
			{ id: 2, login: "bob" },
		];
		expect(unsignedPeople(people, [{ id: 1, login: "alice" }])).toStrictEqual([
			{ id: 2, login: "bob" },
		]);
	});
});

describe(withSignature, () => {
	it("keeps the first signature of an account", () => {
		const first = [{ id: 1, login: "alice", pullRequest: 5 }];
		expect(
			withSignature(first, { id: 1, login: "alice", pullRequest: 9 })
		).toBe(first);
		expect(withSignature(first, { id: 2, login: "bob" })).toHaveLength(2);
	});
});

describe(statusFor, () => {
	it("passes when everyone has signed", () => {
		expect(statusFor({ missing: [], unlinked: [] }).state).toBe("success");
	});

	it("fails and says what is missing, within GitHub's 140 characters", () => {
		const status = statusFor({
			missing: [{ id: 2, login: "bob" }],
			unlinked: [
				{ name: "Carol", sha: "c1" },
				{ name: "Carol", sha: "c2" },
			],
		});
		expect(status).toStrictEqual({
			description: "1 person still to sign, 2 commits not linked to GitHub",
			state: "failure",
		});
		expect(status.description.length).toBeLessThanOrEqual(140);
	});
});

describe(commentFor, () => {
	it("says nothing when everyone has signed", () => {
		expect(commentFor({ missing: [], unlinked: [] })).toBeUndefined();
	});

	it("asks those still to sign, with the exact sentence", () => {
		const comment = commentFor({
			missing: [{ id: 2, login: "bob" }],
			unlinked: [],
		});
		expect(comment).toContain(SIGN_SENTENCE);
		expect(comment).toContain("@bob");
		expect(comment).not.toContain("isn't linked");
	});
});

describe("CLA.md", () => {
	const agreement = readFileSync(
		new URL("../CLA.md", import.meta.url),
		"utf-8"
	);

	it("asks for the sentence that the check accepts", () => {
		expect(agreement).toContain(`> ${SIGN_SENTENCE}`);
	});
});
