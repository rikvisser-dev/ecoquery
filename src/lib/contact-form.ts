import { OPERATOR } from "#/lib/site";

/**
 * What the contact form (src/routes/contact.tsx) offers, where each topic is
 * delivered, and what the browser checks before sending. Kept free of zod:
 * the route's search params read this module and load with every page. The
 * server checks again with the schema in src/lib/contact.ts.
 */

/**
 * RIVI Software's support inbox, which lands in Supsys, its support system.
 * The contact page shows it for anyone who'd rather write directly, and
 * messages are emailed there when Supsys's forms API can't take them.
 */
export const CONTACT_EMAIL = OPERATOR.supportEmail;

/** In the order the form lists them. */
export const CONTACT_TOPIC_KEYS = [
	"question",
	"data",
	"problem",
	"privacy",
	"other",
] as const;

export type ContactTopic = (typeof CONTACT_TOPIC_KEYS)[number];

export interface ContactTopicInfo {
	/** Under the message box: what helps answer this kind of message. */
	hint: string;
	/**
	 * Where the message is emailed: always for a topic that isn't `viaForms`,
	 * and as the fallback for one that is.
	 */
	inbox: string;
	label: string;
	/**
	 * Handed to Supsys's forms API (src/lib/supsys.ts), which opens a
	 * conversation with the visitor as its contact. The forms API only opens
	 * conversations on the support inbox, so a topic with a team mailbox of
	 * its own in Supsys is emailed there instead.
	 */
	viaForms: boolean;
}

export const CONTACT_TOPICS = {
	question: {
		label: "A question",
		inbox: CONTACT_EMAIL,
		viaForms: true,
		hint: "About a figure, how the estimates work, or anything else on the site.",
	},
	data: {
		label: "A source or correction for the data",
		inbox: CONTACT_EMAIL,
		viaForms: true,
		hint: "Say which figure, and link the source if you can.",
	},
	problem: {
		label: "Something isn't working",
		inbox: CONTACT_EMAIL,
		viaForms: true,
		hint: "Say what you did, what you expected, and what happened instead.",
	},
	privacy: {
		label: "My data or privacy",
		// The address the privacy page gives for using your rights. It is
		// Supsys's Privacy mailbox, which runs the process for a data request.
		inbox: OPERATOR.privacyEmail,
		viaForms: false,
		hint: "For a copy of your data, a correction or a deletion, use the email address on your account.",
	},
	other: {
		label: "Something else",
		inbox: CONTACT_EMAIL,
		viaForms: true,
		hint: "Press, research, or working together: say who you are.",
	},
} as const satisfies Record<ContactTopic, ContactTopicInfo>;

/**
 * The Cloudflare Turnstile widget that keeps bots off the form ("EcoQuery
 * contact form" in the Cloudflare dashboard). The sitekey is public; the
 * secret is TURNSTILE_SECRET on the Worker. The widget allows ecoquery.eu,
 * localhost and 127.0.0.1, and the server only accepts a token made on the
 * site's own hostname with this action.
 */
export const CONTACT_TURNSTILE = {
	sitekey: "0x4AAAAAAG0cxMHhqs8wDXbD",
	action: "contact",
} as const;

export const CONTACT_LIMITS = {
	name: 100,
	/** The longest an email address can be (RFC 5321). */
	email: 254,
	message: 5000,
} as const;

/** The topic named in a link such as /contact?topic=data, if it is one the form offers. */
export const topicParam = (value: unknown): ContactTopic | undefined =>
	CONTACT_TOPIC_KEYS.find((key) => key === value);

/**
 * What to fix before a message can be sent, in words for the form, or
 * undefined when it is ready. The browser's own checks cover required fields,
 * lengths and the email address (with the rule the server uses); this
 * catches what they let through, a name or message of only spaces.
 */
export const contactFormProblem = ({
	name,
	message,
}: {
	message: string;
	name: string;
}): string | undefined => {
	if (!name.trim()) {
		return "Enter your name.";
	}
	if (!message.trim()) {
		return "Write a message.";
	}
	return undefined;
};
