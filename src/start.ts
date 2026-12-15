import { createMiddleware, createStart } from "@tanstack/react-start";

import { runWithReadReplicas } from "#/db/replication";
import { forwardToPostHog, POSTHOG_PROXY_PREFIX } from "#/server/posthog-proxy";
import { limitRequests } from "#/server/rate-limit";

/** The hostname the site is served from. */
const CANONICAL_HOST = "ecoquery.eu";

/**
 * Hostnames that should send visitors to the canonical one: the www form and
 * the .nl domain. Anything else (localhost, preview URLs) is left alone.
 */
const REDIRECTED_HOSTS = new Set([
	"www.ecoquery.eu",
	"ecoquery.nl",
	"www.ecoquery.nl",
]);

const canonicalHost = createMiddleware().server(({ request, next }) => {
	const url = new URL(request.url);
	if (REDIRECTED_HOSTS.has(url.hostname)) {
		url.protocol = "https:";
		url.hostname = CANONICAL_HOST;
		url.port = "";
		throw Response.redirect(url.toString(), 301);
	}
	return next();
});

const posthogProxy = createMiddleware().server(async ({ request, next }) => {
	if (new URL(request.url).pathname.startsWith(POSTHOG_PROXY_PREFIX)) {
		throw await forwardToPostHog(request);
	}
	return next();
});

/** Gives each request its own D1 sessions, so reads can use nearby replicas. */
const d1Sessions = createMiddleware().server(({ request, next }) =>
	runWithReadReplicas(request, async () => await next())
);

export const startInstance = createStart(() => ({
	requestMiddleware: [canonicalHost, limitRequests, posthogProxy, d1Sessions],
}));
