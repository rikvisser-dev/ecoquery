import { describe, expect, it } from "vitest";

import {
	bearerToken,
	generateToken,
	hashToken,
	tokenPrefix,
} from "./api-token";

const SHA256_HEX = /^[0-9a-f]{64}$/u;

describe("API tokens", () => {
	it("makes distinct eq_ tokens that bearerToken accepts", () => {
		const a = generateToken();
		const b = generateToken();
		expect(a).not.toBe(b);
		expect(a.startsWith("eq_")).toBeTruthy();
		expect(bearerToken(`Bearer ${a}`)).toBe(a);
		expect(bearerToken(`bearer   ${a}`)).toBe(a);
	});

	it("rejects missing, foreign and malformed headers", () => {
		expect(bearerToken(null)).toBeNull();
		expect(bearerToken("")).toBeNull();
		expect(bearerToken("Basic dXNlcjpwYXNz")).toBeNull();
		expect(bearerToken("Bearer sk-not-ours")).toBeNull();
		expect(bearerToken(`Bearer ${generateToken()}x`)).toBeNull();
	});

	it("hashes to stable hex SHA-256", async () => {
		const token = generateToken();
		const hash = await hashToken(token);
		expect(hash).toMatch(SHA256_HEX);
		await expect(hashToken(token)).resolves.toBe(hash);
		await expect(hashToken(generateToken())).resolves.not.toBe(hash);
	});

	it("keeps a short prefix in clear", () => {
		const token = generateToken();
		expect(tokenPrefix(token)).toHaveLength(10);
		expect(token.startsWith(tokenPrefix(token))).toBeTruthy();
	});
});
