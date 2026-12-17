import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";

import type { ContactMessage } from "#/lib/contact";
import {
	contactEmail,
	contactMessageSchema,
	supsysSubmission,
} from "#/lib/contact";
import {
	CONTACT_EMAIL,
	CONTACT_TOPICS,
	CONTACT_TURNSTILE,
} from "#/lib/contact-form";
import { ExpectedError } from "#/lib/expected-error";
import { sendToSupsys } from "#/lib/supsys";
import { verifyTurnstile } from "#/lib/turnstile";

import { reportServerError } from "./error-reporting";
import { limitContactMessages } from "./rate-limit";

/**
 * The hostname the site is served from here: localhost in development,
 * ecoquery.eu in production. Turnstile tokens must have been made on it.
 */
const SITE_HOSTNAME = new URL(env.BETTER_AUTH_URL).hostname;

/** The visitor's IP address, as Cloudflare saw it. */
const visitorIp = () =>
	getRequestHeaders().get("cf-connecting-ip") ?? undefined;

/** Throws what the visitor should be told unless the form's Turnstile token checks out. */
const requireHuman = async (token: string) => {
	const verdict = await verifyTurnstile({
		secret: env.TURNSTILE_SECRET,
		token,
		remoteIp: visitorIp(),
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
 * Whether Supsys took the message. False, so it gets emailed instead, for a
 * topic the forms API doesn't take, without SUPSYS_FORMS_TOKEN (local
 * development), or when Supsys is down or refuses it.
 */
const handedToSupsys = async (message: ContactMessage): Promise<boolean> => {
	const token = env.SUPSYS_FORMS_TOKEN.trim();
	if (!(CONTACT_TOPICS[message.topic].viaForms && token)) {
		return false;
	}
	try {
		await sendToSupsys({
			token,
			submission: supsysSubmission(message, visitorIp()),
		});
		return true;
	} catch (error) {
		// The email below still delivers it; the failure is a fault to look into
		reportServerError(error);
		return false;
	}
};

/**
 * Hands a contact form message to Supsys, RIVI Software's support system,
 * once Turnstile has vouched for the visitor: through its forms API, or by
 * email to the topic's inbox, which Supsys also receives. Nothing is kept in
 * this site's database.
 */
export const sendContactMessage = createServerFn({ method: "POST" })
	.middleware([limitContactMessages])
	.validator(contactMessageSchema)
	.handler(async ({ data }) => {
		await requireHuman(data.turnstileToken);
		if (await handedToSupsys(data)) {
			return;
		}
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
