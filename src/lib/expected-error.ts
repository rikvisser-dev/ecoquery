/**
 * An error the user can act on, such as signing in again or waiting out a rate
 * limit. Its message is shown to them, and it is not reported as a bug.
 */
export class ExpectedError extends Error {
	override name = "ExpectedError";
}

/** Whether a thrown value is a bug worth reporting: an Error, and not an expected one. */
export const isReportable = (error: unknown): error is Error =>
	error instanceof Error && !(error instanceof ExpectedError);
