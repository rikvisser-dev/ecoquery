/**
 * API tokens: "eq_" followed by 32 random bytes in base64url. Only the
 * SHA-256 hash is stored, so a leaked database does not leak tokens.
 */

export const TOKEN_PREFIX = "eq_";
const TOKEN_BYTES = 32;
/** How much of the token is kept in clear, to tell tokens apart */
const VISIBLE_CHARS = 10;
const BEARER = /^Bearer\s+(?<token>\S+)$/iu;
const BASE64_PADDING = /[=]+$/u;
const TOKEN_SHAPE = /^eq_[\w-]{43}$/u;

const base64url = (bytes: Uint8Array): string =>
	btoa(String.fromCodePoint(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(BASE64_PADDING, "");

export const generateToken = (): string =>
	`${TOKEN_PREFIX}${base64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)))}`;

export const hashToken = async (token: string): Promise<string> => {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(token)
	);
	return [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
};

export const tokenPrefix = (token: string): string =>
	token.slice(0, VISIBLE_CHARS);

/** The token from an Authorization header, if it is shaped like one of ours. */
export const bearerToken = (header: string | null): string | null => {
	const token = header?.match(BEARER)?.groups?.token;
	return token && TOKEN_SHAPE.test(token) ? token : null;
};
