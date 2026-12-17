import { z } from "zod";

import {
	CONTACT_LIMITS,
	CONTACT_TOPIC_KEYS,
	CONTACT_TOPICS,
} from "#/lib/contact-form";
import { SITE_URL } from "#/lib/site";
import type { SupsysSubmission } from "#/lib/supsys";
import { SUPSYS_FORM_NAME } from "#/lib/supsys";
import { MAX_TURNSTILE_TOKEN_LENGTH } from "#/lib/turnstile";

/**
 * Checks a contact form message on the server and turns it into an email.
 * Only the server imports this module, which keeps zod out of the page.
 */

/** Runs of whitespace, newlines included, which have no place in a name or a subject line. */
const WHITESPACE = /\s+/gu;

export const contactMessageSchema = z.object({
	name: z
		.string()
		.transform((name) => name.replaceAll(WHITESPACE, " ").trim())
		.pipe(z.string().min(1).max(CONTACT_LIMITS.name)),
	// The same rule as the browser's own check of an email field
	email: z
		.string()
		.trim()
		.pipe(z.email({ pattern: z.regexes.html5Email }).max(CONTACT_LIMITS.email)),
	topic: z.enum(CONTACT_TOPIC_KEYS),
	message: z.string().trim().min(1).max(CONTACT_LIMITS.message),
	/** From the Turnstile widget on the form, checked with Siteverify before anything is sent. */
	turnstileToken: z.string().min(1).max(MAX_TURNSTILE_TOKEN_LENGTH),
});

/** What the form sends, before validation. */
export type ContactMessageInput = z.input<typeof contactMessageSchema>;
export type ContactMessage = z.output<typeof contactMessageSchema>;

/** Sent from the address password resets come from. */
const FROM = { name: "EcoQuery contact form", email: "no-reply@ecoquery.eu" };

const subjectFor = ({ name, topic }: ContactMessage) =>
	`${CONTACT_TOPICS[topic].label}, from ${name}`;

/**
 * The message as Supsys's forms API takes it: the visitor becomes the
 * conversation's contact, with the topic written above the message.
 */
export const supsysSubmission = (
	message: ContactMessage,
	ip: string | undefined
): SupsysSubmission => ({
	email: message.email,
	name: message.name,
	subject: subjectFor(message),
	message: message.message,
	details: [{ label: "Topic", value: CONTACT_TOPICS[message.topic].label }],
	form: SUPSYS_FORM_NAME,
	...(ip ? { ip } : {}),
});

/**
 * The email a message becomes, for a topic Supsys's forms API doesn't take,
 * or when it is down. Plain text only, so nothing a visitor types
 * can turn into markup. Replying answers the visitor.
 */
export const contactEmail = (contact: ContactMessage) => {
	const { name, email, topic, message } = contact;
	const { label, inbox } = CONTACT_TOPICS[topic];
	return {
		from: FROM,
		to: inbox,
		replyTo: { name, email },
		subject: subjectFor(contact),
		text: [
			`From: ${name} <${email}>`,
			`Topic: ${label}`,
			"",
			message,
			"",
			"--",
			`Sent with the contact form at ${SITE_URL}/contact. Reply to this email to answer ${name}.`,
		].join("\n"),
	};
};
