import { describe, expect, it } from "vitest";

import { requestAudience } from "./audience";

describe("the audience of a request", () => {
	it.each([
		["no cookies", {}, "visitor"],
		["unrelated cookies only", { cookie: "theme=dark" }, "visitor"],
		[
			"a session cookie (local dev)",
			{ cookie: "better-auth.session_token=abc.def" },
			"signed_in",
		],
		[
			"a session cookie (https)",
			{ cookie: "__Secure-better-auth.session_token=abc.def; theme=dark" },
			"signed_in",
		],
		["an API token", { authorization: "Bearer eq_0123456789abcdef" }, "agent"],
	])("with %s is %s", (_case, headers, audience) => {
		expect(requestAudience(new Headers(headers))).toBe(audience);
	});

	it("counts an API token as an agent, even with a session cookie", () => {
		const headers = new Headers({
			authorization: "Bearer eq_0123456789abcdef",
			cookie: "__Secure-better-auth.session_token=abc.def",
		});
		expect(requestAudience(headers)).toBe("agent");
	});
});
