/**
 * Checks a Cloudflare Turnstile token with Siteverify, from the server only:
 * the secret must never reach the browser. Kept free of Workers imports so
 * tests can run it with a stand-in fetch.
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */

const SITEVERIFY_URL =
	"https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Turnstile tokens are at most this long. */
export const MAX_TURNSTILE_TOKEN_LENGTH = 2048;

/** Siteverify normally answers in well under a second. */
const TIMEOUT_MS = 10_000;

/** Error codes that mean the server's secret is wrong, not the visitor's token. */
const SECRET_ERRORS = new Set(["missing-input-secret", "invalid-input-secret"]);

/** What a token must say about where it came from. */
export interface TurnstileExpectation {
	/** The widget's `action`, so a token from one form can't be used on another. */
	action: string;
	/** The page's hostname, so a token made on localhost can't be used in production. */
	hostname: string;
}

export type TurnstileVerdict =
	| { outcome: "passed" }
	/** The token is spent, expired, forged, or from another form or site. */
	| { outcome: "failed"; errorCodes: string[] }
	/** Siteverify couldn't be asked, or our secret is wrong: a fault on this side. */
	| { outcome: "unavailable"; error: Error };

interface SiteverifyResult {
	action?: unknown;
	"error-codes"?: unknown;
	hostname?: unknown;
	success?: unknown;
}

const isSiteverifyResult = (value: unknown): value is SiteverifyResult =>
	typeof value === "object" && value !== null;

const errorCodesOf = (result: SiteverifyResult): string[] =>
	Array.isArray(result["error-codes"])
		? result["error-codes"].filter((code) => typeof code === "string")
		: [];

/** Reads Siteverify's answer: a pass needs success, the right action and the right hostname. */
export const judgeSiteverify = (
	result: unknown,
	expected: TurnstileExpectation
): TurnstileVerdict => {
	if (!isSiteverifyResult(result)) {
		return {
			outcome: "unavailable",
			error: new Error("Siteverify answered with something other than JSON"),
		};
	}
	const errorCodes = errorCodesOf(result);
	if (errorCodes.some((code) => SECRET_ERRORS.has(code))) {
		return {
			outcome: "unavailable",
			error: new Error(
				`Siteverify refused the Turnstile secret: ${errorCodes.join(", ")}`
			),
		};
	}
	const passed =
		result.success === true &&
		result.action === expected.action &&
		result.hostname === expected.hostname;
	return passed ? { outcome: "passed" } : { outcome: "failed", errorCodes };
};

/**
 * Asks Siteverify about a token. Each token can be redeemed once, so a second
 * check of the same token fails.
 */
export const verifyTurnstile = async ({
	secret,
	token,
	remoteIp,
	expected,
}: {
	expected: TurnstileExpectation;
	/** The visitor's IP address, which Siteverify uses as one more signal. */
	remoteIp?: string;
	secret: string;
	token: string;
}): Promise<TurnstileVerdict> => {
	if (token.length === 0 || token.length > MAX_TURNSTILE_TOKEN_LENGTH) {
		return { outcome: "failed", errorCodes: ["invalid-input-response"] };
	}
	const body = new URLSearchParams({ secret, response: token });
	if (remoteIp) {
		body.set("remoteip", remoteIp);
	}
	try {
		const response = await fetch(SITEVERIFY_URL, {
			method: "POST",
			body,
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) {
			throw new Error(`Siteverify answered ${response.status}`);
		}
		return judgeSiteverify(await response.json(), expected);
	} catch (error) {
		return {
			outcome: "unavailable",
			error:
				error instanceof Error ? error : new Error("Siteverify request failed"),
		};
	}
};
