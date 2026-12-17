import { describe, expect, it } from "vitest";

import type { ContactMessageInput } from "#/lib/contact";
import { contactEmail, contactMessageSchema } from "#/lib/contact";
import {
	CONTACT_LIMITS,
	contactFormProblem,
	topicParam,
} from "#/lib/contact-form";

const MESSAGE: ContactMessageInput = {
	name: "Ada Lovelace",
	email: "ada@example.com",
	topic: "question",
	message: "How was the water figure for images worked out?",
	turnstileToken: "0.turnstile-token",
};

const parse = (overrides: Partial<ContactMessageInput>) =>
	contactMessageSchema.safeParse({ ...MESSAGE, ...overrides });

const accepts = (overrides: Partial<ContactMessageInput>) =>
	parse(overrides).success;

const tooLong = (limit: number) => "a".repeat(limit + 1);

const emailFor = (overrides: Partial<ContactMessageInput>) =>
	contactEmail(contactMessageSchema.parse({ ...MESSAGE, ...overrides }));

describe("checking a message on the server", () => {
	it("accepts a filled-in form", () => {
		expect(accepts({})).toBeTruthy();
	});

	it("trims every field and folds a name onto one line", () => {
		const result = parse({
			name: "  Ada\r\n Bcc: everyone@example.com ",
			email: " ada@example.com ",
			message: "\n Hello \n",
		});
		expect(result.data).toMatchObject({
			name: "Ada Bcc: everyone@example.com",
			email: "ada@example.com",
			message: "Hello",
		});
	});

	it("keeps line breaks inside the message", () => {
		expect(parse({ message: "One\n\nTwo" }).data?.message).toBe("One\n\nTwo");
	});

	it("refuses a blank name or message", () => {
		expect(accepts({ name: " \n " })).toBeFalsy();
		expect(accepts({ message: "   " })).toBeFalsy();
	});

	it("takes the addresses a browser's email field takes, and no others", () => {
		expect(accepts({ email: "ada@localhost" })).toBeTruthy();
		expect(accepts({ email: "ada" })).toBeFalsy();
		expect(accepts({ email: "ada@example.com, eve@example.com" })).toBeFalsy();
	});

	it("refuses a message without a Turnstile token", () => {
		expect(accepts({ turnstileToken: "" })).toBeFalsy();
		expect(accepts({ turnstileToken: tooLong(2048) })).toBeFalsy();
	});

	it("refuses a topic the form doesn't offer", () => {
		expect(accepts({ topic: "sales" as never })).toBeFalsy();
	});

	it("refuses text over the limits", () => {
		expect(accepts({ name: tooLong(CONTACT_LIMITS.name) })).toBeFalsy();
		expect(accepts({ message: tooLong(CONTACT_LIMITS.message) })).toBeFalsy();
	});
});

describe(contactFormProblem, () => {
	it("has nothing to say about a filled-in form", () => {
		expect(contactFormProblem(MESSAGE)).toBeUndefined();
	});

	it("catches the blanks a browser lets through, which the server refuses", () => {
		const blankName = { ...MESSAGE, name: " \n " };
		const blankMessage = { ...MESSAGE, message: "   " };
		expect(contactFormProblem(blankName)).toBe("Enter your name.");
		expect(contactFormProblem(blankMessage)).toBe("Write a message.");
		expect(accepts(blankName)).toBeFalsy();
		expect(accepts(blankMessage)).toBeFalsy();
	});
});

describe(contactEmail, () => {
	it("lets a reply go straight to the visitor", () => {
		expect(emailFor({}).replyTo).toStrictEqual({
			name: "Ada Lovelace",
			email: "ada@example.com",
		});
	});

	it("names the topic and sender in the subject", () => {
		expect(emailFor({}).subject).toBe("A question, from Ada Lovelace");
	});

	it("carries the message as written", () => {
		const { text } = emailFor({});
		expect(text).toContain("From: Ada Lovelace <ada@example.com>");
		expect(text).toContain(MESSAGE.message);
	});

	it("sends each topic to the inbox that handles it", () => {
		expect(emailFor({ topic: "question" }).to).toBe("info@ecoquery.eu");
		expect(emailFor({ topic: "data" }).to).toBe("info@ecoquery.eu");
		expect(emailFor({ topic: "problem" }).to).toBe("support@ecoquery.eu");
		// The address the privacy page gives for using your rights
		expect(emailFor({ topic: "privacy" }).to).toBe("privacy@rivi.software");
	});
});

describe(topicParam, () => {
	it("reads a topic the form offers", () => {
		expect(topicParam("data")).toBe("data");
	});

	it("ignores anything else", () => {
		expect(topicParam("sales")).toBeUndefined();
		expect(topicParam(2)).toBeUndefined();
		expect(topicParam(undefined)).toBeUndefined();
	});
});
