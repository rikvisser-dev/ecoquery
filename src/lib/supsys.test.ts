import { describe, expect, it, vi } from "vitest";

import type { SupsysSubmission } from "#/lib/supsys";
import { SUPSYS_FORMS_URL, sendToSupsys } from "#/lib/supsys";

const SUBMISSION: SupsysSubmission = {
	email: "ada@example.com",
	name: "Ada Lovelace",
	subject: "A question, from Ada Lovelace",
	message: "How was the water figure worked out?",
	details: [{ label: "Topic", value: "A question" }],
	form: "EcoQuery",
};

const answering = (status: number) =>
	vi.fn<typeof fetch>(() =>
		Promise.resolve(
			Response.json({ conversationId: "c1", replyTo: "r@x" }, { status })
		)
	);

describe(sendToSupsys, () => {
	it("posts the submission to the forms API with the bearer token", async () => {
		const fetcher = answering(201);
		await sendToSupsys({ submission: SUBMISSION, token: "tok", fetcher });

		const [url, init] = fetcher.mock.calls[0] ?? [];
		expect(url).toBe(SUPSYS_FORMS_URL);
		expect(init?.method).toBe("POST");
		expect(init?.headers).toMatchObject({ authorization: "Bearer tok" });
		expect(JSON.parse(String(init?.body))).toStrictEqual(SUBMISSION);
	});

	it("throws when Supsys doesn't take it, so the message gets emailed instead", async () => {
		await expect(
			sendToSupsys({
				submission: SUBMISSION,
				token: "wrong",
				fetcher: answering(401),
			})
		).rejects.toThrow("HTTP 401");
	});

	it("throws when Supsys can't be reached", async () => {
		const fetcher = vi.fn<typeof fetch>(() =>
			Promise.reject(new TypeError("network down"))
		);
		await expect(
			sendToSupsys({ submission: SUBMISSION, token: "tok", fetcher })
		).rejects.toThrow("network down");
	});
});
