import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";

import { contactEmail, contactMessageSchema } from "#/lib/contact";
import { CONTACT_EMAIL, CONTACT_TURNSTILE } from "#/lib/contact-form";
import { ExpectedError } from "#/lib/expected-error";
import { verifyTurnstile } from "#/lib/turnstile";

import { reportServerError } from "./error-reporting";
import { limitContactMessages } from "./rate-limit";

/**
 * The hostname the site is served from here: localhost in development,
 * ecoquery.eu in production. Turnstile tokens must have been made on it.
 */
const SITE_HOSTNAME = new URL(env.BETTER_AUTH_URL).hostname;

/** Throws what the visitor should be told unless the form's Turnstile token checks out. */
const requireHuman = async (token: string) => {
	const verdict = await verifyTurnstile({
		secret: env.TURNSTILE_SECRET,
		token,
		remoteIp: getRequestHeaders().get("cf-connecting-ip") ?? undefined,
		expected: { action: CONTACT_TURNSTILE.action, hostname: SITE_HOSTNAME },
	});
	if (verdict.outcome === "unavailable") {
		reportServerError(verdict.error);
		throw new ExpectedError(
			`The spam check isn't answering. Try again in a minute, or email ${CONTACT_EMAIL}.`
		);
	}
	if (verdict.outcome === "failed") {
		throw new ExpectedError("The spam check didn't pass. Send it again.");
	}
};

/**
 * Emails a contact form message to the inbox for its topic, once Turnstile
 * has vouched for the visitor. Nothing is kept in the database.
 */
export const sendContactMessage = createServerFn({ method: "POST" })
	.middleware([limitContactMessages])
	.validator(contactMessageSchema)
	.handler(async ({ data }) => {
		await requireHuman(data.turnstileToken);
		try {
			await env.EMAIL.send(contactEmail(data));
		} catch (error) {
			// The visitor sees what to do instead; the failure itself is a fault
			reportServerError(error);
			throw new ExpectedError(
				`Your message couldn't be sent. Try again, or email ${CONTACT_EMAIL}.`,
				{ cause: error }
			);
		}
	});
