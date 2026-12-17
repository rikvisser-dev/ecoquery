/**
 * Hands contact form messages to Supsys, RIVI Software's support system, the
 * way rivi.software's own contact form does: `POST /api/forms` with the
 * bearer token Supsys keeps as `FORMS_API_TOKEN` (here SUPSYS_FORMS_TOKEN).
 * Supsys opens a conversation with the visitor as its contact, so the team
 * replies from Supsys. The site checks for bots itself. Kept free of Workers
 * imports so tests can run it with a stand-in fetch.
 */

export const SUPSYS_FORMS_URL = "https://supsys.rivi.software/api/forms";

/** How Supsys's notices and conversation list name where a message came from. */
export const SUPSYS_FORM_NAME = "EcoQuery";

/** Supsys answers in well under a second, unless its spam filter is slow (it gives up after 4). */
const TIMEOUT_MS = 10_000;

/** What `POST /api/forms` takes (`FormBody` in Supsys). */
export interface SupsysSubmission {
	/** The form's other fields, which Supsys writes above the message. */
	details: { label: string; value: string }[];
	email: string;
	form: string;
	/** The visitor's IP address, which Supsys checks against its block list and does not store. */
	ip?: string;
	message: string;
	name: string;
	subject: string;
}

/**
 * Sends a submission to Supsys. Throws when Supsys didn't take it, so the
 * caller can email the message instead and nothing is lost.
 */
export const sendToSupsys = async ({
	submission,
	token,
	fetcher = fetch,
}: {
	fetcher?: typeof fetch;
	submission: SupsysSubmission;
	token: string;
}): Promise<void> => {
	const response = await fetcher(SUPSYS_FORMS_URL, {
		method: "POST",
		headers: {
			authorization: `Bearer ${token}`,
			"content-type": "application/json",
		},
		body: JSON.stringify(submission),
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!response.ok) {
		throw new Error(
			`Supsys refused a contact message: HTTP ${response.status}`
		);
	}
};
