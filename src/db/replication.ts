import { AsyncLocalStorage } from "node:async_hooks";

/**
 * D1 read replication through the Sessions API.
 *
 * Each request gets its own D1 session per database, so reads can be answered
 * by a nearby replica. The session's bookmark travels between requests in a
 * cookie, so a visitor's reads are never older than their last write: after
 * saving an entry, the next page shows it even if a replica is a little behind.
 *
 * Without replication enabled on the database, every query goes to the
 * primary and this code changes nothing but the cookie.
 */

/** Bookmarks look like `00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683`. */
const BOOKMARK_PATTERN = /^[\da-f-]{1,200}$/iu;

/** A bookmark only matters until replicas catch up, which takes seconds. */
const BOOKMARK_MAX_AGE_SECONDS = 60 * 60;

interface OpenSession {
	session: D1DatabaseSession;
	/** The bookmark the request arrived with, if any */
	startBookmark: string | undefined;
}

interface RequestSessions {
	cookies: Map<string, string>;
	/** Sessions opened so far, by cookie name */
	open: Map<string, OpenSession>;
}

const requestSessions = new AsyncLocalStorage<RequestSessions>();

const parseCookies = (header: string | null): Map<string, string> => {
	const cookies = new Map<string, string>();
	for (const part of header?.split(";") ?? []) {
		const separator = part.indexOf("=");
		if (separator > 0) {
			cookies.set(
				part.slice(0, separator).trim(),
				part.slice(separator + 1).trim()
			);
		}
	}
	return cookies;
};

/**
 * Stands in for a D1 binding. Each query goes through the current request's
 * session, which is opened on first use, so requests that never touch the
 * database get no session and no cookie. Outside a request, queries go to the
 * primary.
 */
export const withReadReplicas = (
	database: D1Database,
	cookieName: string
): D1Database => {
	const current = (): D1Database | D1DatabaseSession => {
		const store = requestSessions.getStore();
		if (!store) {
			return database;
		}
		const existing = store.open.get(cookieName);
		if (existing) {
			return existing.session;
		}
		const cookie = store.cookies.get(cookieName);
		const startBookmark =
			cookie && BOOKMARK_PATTERN.test(cookie) ? cookie : undefined;
		// Without a bookmark, any replica may answer the first query.
		const session = database.withSession(
			startBookmark ?? "first-unconstrained"
		);
		store.open.set(cookieName, { session, startBookmark });
		return session;
	};

	return {
		prepare: (query) => current().prepare(query),
		batch: (statements) => current().batch(statements),
		exec: (query) => database.exec(query),
		withSession: (constraintOrBookmark) =>
			database.withSession(constraintOrBookmark),
		dump: () => database.dump(),
	};
};

const bookmarkCookies = (store: RequestSessions, secure: boolean): string[] => {
	const cookies: string[] = [];
	for (const [name, { session, startBookmark }] of store.open) {
		const bookmark = session.getBookmark();
		if (bookmark && bookmark !== startBookmark) {
			const attributes = [
				`${name}=${bookmark}`,
				"Path=/",
				`Max-Age=${BOOKMARK_MAX_AGE_SECONDS}`,
				"HttpOnly",
				"SameSite=Lax",
			];
			if (secure) {
				attributes.push("Secure");
			}
			cookies.push(attributes.join("; "));
		}
	}
	return cookies;
};

/** Adds headers, copying the response first when its headers are read-only. */
const appendSetCookies = (response: Response, cookies: string[]): Response => {
	if (cookies.length === 0) {
		return response;
	}
	let target = response;
	try {
		for (const cookie of cookies) {
			target.headers.append("set-cookie", cookie);
		}
	} catch {
		target = new Response(response.body, response);
		for (const cookie of cookies) {
			target.headers.append("set-cookie", cookie);
		}
	}
	return target;
};

/**
 * Runs a request with its own D1 sessions, then saves each session's latest
 * bookmark in a cookie. Queries that run after the response has started
 * (streamed rendering) still use the session; their bookmark just isn't saved.
 */
export const runWithReadReplicas = async <
	TResult extends { response: Response },
>(
	request: Request,
	handle: () => Promise<TResult>
): Promise<TResult> => {
	const store: RequestSessions = {
		cookies: parseCookies(request.headers.get("cookie")),
		open: new Map(),
	};
	const result = await requestSessions.run(store, handle);
	const secure = new URL(request.url).protocol === "https:";
	return {
		...result,
		response: appendSetCookies(result.response, bookmarkCookies(store, secure)),
	};
};
