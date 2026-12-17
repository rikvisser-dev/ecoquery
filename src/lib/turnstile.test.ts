import { afterEach, describe, expect, it, vi } from "vitest";

import {
	judgeSiteverify,
	MAX_TURNSTILE_TOKEN_LENGTH,
	verifyTurnstile,
} from "#/lib/turnstile";

const EXPECTED = { action: "contact", hostname: "ecoquery.eu" };

const PASS = {
	success: true,
	action: "contact",
	hostname: "ecoquery.eu",
	"error-codes": [],
};

const answer = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));

const verify = (token = "token") =>
	verifyTurnstile({
		secret: "secret",
		token,
		remoteIp: "203.0.113.7",
		expected: EXPECTED,
	});

describe(judgeSiteverify, () => {
	it("passes a successful token from the right form and site", () => {
		expect(judgeSiteverify(PASS, EXPECTED)).toStrictEqual({
			outcome: "passed",
		});
	});

	it("fails a token Turnstile didn't accept, with its reasons", () => {
		const spent = {
			success: false,
			"error-codes": ["timeout-or-duplicate"],
		};
		expect(judgeSiteverify(spent, EXPECTED)).toStrictEqual({
			outcome: "failed",
			errorCodes: ["timeout-or-duplicate"],
		});
	});

	it("fails a token made for another form", () => {
		const signup = { ...PASS, action: "signup" };
		expect(judgeSiteverify(signup, EXPECTED).outcome).toBe("failed");
	});

	it("fails a token made on another site, such as localhost", () => {
		const local = { ...PASS, hostname: "localhost" };
		expect(judgeSiteverify(local, EXPECTED).outcome).toBe("failed");
	});

	it("treats a refused secret as a fault on this side, not the visitor's", () => {
		const badSecret = {
			success: false,
			"error-codes": ["invalid-input-secret"],
		};
		expect(judgeSiteverify(badSecret, EXPECTED).outcome).toBe("unavailable");
	});
});

describe(verifyTurnstile, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("sends the secret, token and visitor's address to Siteverify", async () => {
		const fetchMock = answer(PASS);
		vi.stubGlobal("fetch", fetchMock);
		await expect(verify()).resolves.toStrictEqual({ outcome: "passed" });
		const [url, init] = fetchMock.mock.calls[0] ?? [];
		expect(url).toBe(
			"https://challenges.cloudflare.com/turnstile/v0/siteverify"
		);
		expect(
			Object.fromEntries(new URLSearchParams(String(init?.body)))
		).toStrictEqual({
			secret: "secret",
			response: "token",
			remoteip: "203.0.113.7",
		});
	});

	it("fails an empty or overlong token without asking Siteverify", async () => {
		const fetchMock = answer(PASS);
		vi.stubGlobal("fetch", fetchMock);
		await expect(verify("")).resolves.toMatchObject({ outcome: "failed" });
		await expect(
			verify("a".repeat(MAX_TURNSTILE_TOKEN_LENGTH + 1))
		).resolves.toMatchObject({ outcome: "failed" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("is unavailable when Siteverify can't be reached or answers with an error", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn<typeof fetch>(() => Promise.reject(new TypeError("fetch failed")))
		);
		await expect(verify()).resolves.toMatchObject({ outcome: "unavailable" });

		vi.stubGlobal("fetch", answer({}, 500));
		await expect(verify()).resolves.toMatchObject({ outcome: "unavailable" });
	});
});
