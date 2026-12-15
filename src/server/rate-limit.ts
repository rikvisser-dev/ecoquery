import { createMiddleware } from "@tanstack/react-start";
import { env } from "cloudflare:workers";

import { ExpectedError } from "#/lib/expected-error";

import { requireUser } from "./auth";

/**
 * Rate limits outside of sign-in. Auth endpoints have their own stricter,
 * D1-backed limits in src/lib/auth.ts. These use Cloudflare's rate-limit
 * bindings (cloudflare.config.ts), which count per location and cost no
 * database writes, so they suit high-volume checks.
 */

export const RATE_LIMITED_MESSAGE =
	"Too many requests. Wait a minute and try again.";

/** Request middleware: caps each IP address across every request the Worker handles. */
export const limitRequests = createMiddleware().server(
	async ({ request, next }) => {
		// Only Cloudflare sets this header; local requests without it aren't counted.
		const ip = request.headers.get("cf-connecting-ip");
		if (ip) {
			const { success } = await env.REQUEST_LIMITER.limit({ key: ip });
			if (!success) {
				throw new Response(RATE_LIMITED_MESSAGE, {
					status: 429,
					headers: { "retry-after": "60", "content-type": "text/plain" },
				});
			}
		}
		return next();
	}
);

/**
 * Server function middleware for writes: requires a signed-in user and caps
 * how often they can change data. The message reaches the page's error text.
 */
export const limitWrites = createMiddleware({ type: "function" })
	.middleware([requireUser])
	.server(async ({ context, next }) => {
		const { success } = await env.WRITE_LIMITER.limit({ key: context.userId });
		if (!success) {
			throw new ExpectedError(RATE_LIMITED_MESSAGE);
		}
		return next();
	});
