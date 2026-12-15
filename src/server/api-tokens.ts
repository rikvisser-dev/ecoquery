import { createServerFn } from "@tanstack/react-start";
import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import { apiToken } from "#/db/schema";
import { generateToken, hashToken, tokenPrefix } from "#/lib/api-token";
import { ExpectedError } from "#/lib/expected-error";

import { requireUser } from "./auth";
import { limitWrites } from "./rate-limit";

/** Enough for every machine and agent someone might use */
const MAX_TOKENS_PER_USER = 20;

export const listApiTokens = createServerFn({ method: "GET" })
	.middleware([requireUser])
	.handler(({ context }) =>
		db
			.select({
				id: apiToken.id,
				name: apiToken.name,
				prefix: apiToken.prefix,
				createdAt: apiToken.createdAt,
				lastUsedAt: apiToken.lastUsedAt,
			})
			.from(apiToken)
			.where(eq(apiToken.userId, context.userId))
			.orderBy(desc(apiToken.createdAt))
	);

/**
 * Makes a token and returns it, with its id so the setup wizard can watch for
 * its first use. This is the only time the token is readable.
 */
export const createApiToken = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(z.object({ name: z.string().trim().min(1).max(60) }))
	.handler(async ({ context, data }) => {
		const [{ tokens }] = await db
			.select({ tokens: count() })
			.from(apiToken)
			.where(eq(apiToken.userId, context.userId));
		if (tokens >= MAX_TOKENS_PER_USER) {
			throw new ExpectedError(
				`You have ${MAX_TOKENS_PER_USER} tokens already. Revoke one first.`
			);
		}
		const id = crypto.randomUUID();
		const token = generateToken();
		await db.insert(apiToken).values({
			id,
			userId: context.userId,
			name: data.name,
			tokenHash: await hashToken(token),
			prefix: tokenPrefix(token),
		});
		return { id, token };
	});

export const revokeApiToken = createServerFn({ method: "POST" })
	.middleware([limitWrites])
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ context, data }) => {
		await db
			.delete(apiToken)
			.where(
				and(eq(apiToken.id, data.id), eq(apiToken.userId, context.userId))
			);
	});
