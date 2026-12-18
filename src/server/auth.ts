import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { toShard } from "#/db/shard-routing";
import { auth } from "#/lib/auth";
import { ExpectedError } from "#/lib/expected-error";

/** Returns the current session, or null when signed out. Safe to call anywhere. */
export const getSession = createServerFn({ method: "GET" }).handler(
	async () => {
		const session = await auth.api.getSession({ headers: getRequestHeaders() });
		if (!session) {
			return null;
		}
		return {
			user: {
				id: session.user.id,
				name: session.user.name,
				email: session.user.email,
				/** When the account was made, sent to PostHog as signed_up_at */
				createdAt: session.user.createdAt.toISOString(),
				/** Settings → Privacy: PostHog isn't told who this is */
				analyticsAnonymous: session.user.analyticsAnonymous === true,
			},
		};
	}
);

/** Server function middleware that rejects unauthenticated calls. */
export const requireUser = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const session = await auth.api.getSession({ headers: getRequestHeaders() });
		if (!session) {
			throw new ExpectedError("Unauthorized");
		}
		return next({
			context: {
				userId: session.user.id,
				// Which database holds this user's usage data (src/db/shards.ts)
				shard: toShard(session.user.shard),
			},
		});
	}
);
