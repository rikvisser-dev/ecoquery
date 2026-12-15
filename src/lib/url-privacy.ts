const ABSOLUTE_URL = /^https?:\/\//u;

/**
 * A URL without its query string, which can carry secrets such as the token
 * in a password-reset link. Anything that isn't an absolute URL is unchanged.
 */
export const withoutQuery = (value: string): string => {
	if (!ABSOLUTE_URL.test(value)) {
		return value;
	}
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return value;
	}
	if (!url.search) {
		return value;
	}
	url.search = "";
	return url.toString();
};

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

/**
 * Removes the query string from every URL in a set of analytics properties,
 * however deeply nested, in place.
 */
export const stripQueryStrings = (
	properties: Record<string, unknown>
): void => {
	for (const [key, value] of Object.entries(properties)) {
		if (typeof value === "string") {
			properties[key] = withoutQuery(value);
		} else if (isObject(value)) {
			stripQueryStrings(value);
		}
	}
};
