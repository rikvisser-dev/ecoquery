import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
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

/** The visitor's IP address. Only Cloudflare sets this header, so local requests have none. */
const visitorIp = (headers: Headers): string | null =>
	headers.get("cf-connecting-ip");

/** Request middleware: caps each IP address across every request the Worker handles. */
export const limitRequests = createMiddleware().server(
	async ({ request, next }) => {
		const ip = visitorIp(request.headers);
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

/**
 * Server function middleware for the contact form, which anyone can use and
 * which sends an email each time: caps messages per IP address.
 */
export const limitContactMessages = createMiddleware({
	type: "function",
}).server(async ({ next }) => {
	const ip = visitorIp(getRequestHeaders());
	if (ip) {
		const { success } = await env.CONTACT_LIMITER.limit({ key: ip });
		if (!success) {
			throw new ExpectedError(
				"That's a lot of messages at once. Wait a minute and try again."
			);
		}
	}
	return next();
});
