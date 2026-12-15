import { createSerializationAdapter } from "@tanstack/react-router";

/** A literal, not the class name, which minifying may change. */
const SERVER_ERROR_NAME = "ServerError";

/**
 * The browser's copy of an error the server threw. Only the message crosses,
 * never the stack, and the server has already reported the original.
 */
export class ServerError extends Error {
	override name = SERVER_ERROR_NAME;
}

/**
 * Carries errors from the server to the browser, for server-rendered pages and
 * server function calls alike. Like TanStack's default it sends only the
 * message. On the way out the server reports the original, which still has
 * its real stack; in the browser it arrives as a ServerError, so the browser
 * knows not to report it again.
 */
export const createErrorAdapter = (report: (error: Error) => void) =>
	createSerializationAdapter({
		key: "ecoquery-error",
		test: (value: unknown): value is Error => value instanceof Error,
		toSerializable: (error) => {
			report(error);
			return { message: error.message };
		},
		fromSerializable: ({ message }: { message: string }) =>
			new ServerError(message),
	});

/** Whether a PostHog event is the browser's copy of an error the server reported. */
export const isServerErrorCopy = (event: {
	event: string;
	properties?: Record<string, unknown>;
}): boolean => {
	if (event.event !== "$exception") {
		return false;
	}
	const list = event.properties?.$exception_list;
	return Array.isArray(list) && list[0]?.type === SERVER_ERROR_NAME;
};
