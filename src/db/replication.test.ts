import { describe, expect, it } from "vitest";

import { runWithReadReplicas, withReadReplicas } from "./replication";

const COOKIE = "d1-bookmark";
const START = "00000001-00000002-00000003-aaaa";
const AFTER_WRITE = "00000001-00000002-00000009-bbbb";

/** A D1 binding that records how sessions are opened and where queries go. */
const fakeDatabase = (bookmarkAfterQuery: string | null) => {
	const opened: string[] = [];
	const queries: string[] = [];
	const statement = (target: string, query: string) => {
		queries.push(`${target}: ${query}`);
		return {} as D1PreparedStatement;
	};
	const database = {
		prepare: (query: string) => statement("primary", query),
		batch: () => Promise.resolve([]),
		exec: () => Promise.resolve({ count: 0, duration: 0 }),
		dump: () => Promise.resolve(new ArrayBuffer(0)),
		withSession: (constraintOrBookmark = "first-unconstrained") => {
			opened.push(constraintOrBookmark);
			let bookmark: string | null = null;
			return {
				prepare: (query: string) => {
					bookmark = bookmarkAfterQuery;
					return statement("session", query);
				},
				batch: () => Promise.resolve([]),
				getBookmark: () => bookmark,
			};
		},
	} as unknown as D1Database;
	return { database, opened, queries };
};

const request = (cookie?: string, url = "https://ecoquery.eu/dashboard") =>
	new Request(url, { headers: cookie ? { cookie } : {} });

const respond = () => Promise.resolve({ response: new Response("ok") });

describe(withReadReplicas, () => {
	it("starts unconstrained and saves the new bookmark in a cookie", async () => {
		const { database, opened } = fakeDatabase(AFTER_WRITE);
		const replicated = withReadReplicas(database, COOKIE);

		const { response } = await runWithReadReplicas(request(), () => {
			replicated.prepare("select 1");
			return respond();
		});

		expect(opened).toStrictEqual(["first-unconstrained"]);
		expect(response.headers.get("set-cookie")).toBe(
			`${COOKIE}=${AFTER_WRITE}; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax; Secure`
		);
	});

	it("continues from the bookmark the request carries", async () => {
		const { database, opened } = fakeDatabase(START);
		const replicated = withReadReplicas(database, COOKIE);

		const { response } = await runWithReadReplicas(
			request(`other=1; ${COOKIE}=${START}`),
			() => {
				replicated.prepare("select 1");
				return respond();
			}
		);

		expect(opened).toStrictEqual([START]);
		// Unchanged bookmark: nothing to send back.
		expect(response.headers.get("set-cookie")).toBeNull();
	});

	it("opens one session per request, shared by all its queries", async () => {
		const { database, opened, queries } = fakeDatabase(AFTER_WRITE);
		const replicated = withReadReplicas(database, COOKIE);

		await runWithReadReplicas(request(), () => {
			replicated.prepare("select 1");
			replicated.prepare("select 2");
			return respond();
		});

		expect(opened).toHaveLength(1);
		expect(queries).toStrictEqual(["session: select 1", "session: select 2"]);
	});

	it("ignores a cookie that isn't a bookmark", async () => {
		const { database, opened } = fakeDatabase(null);
		const replicated = withReadReplicas(database, COOKIE);

		await runWithReadReplicas(request(`${COOKIE}=<script>`), () => {
			replicated.prepare("select 1");
			return respond();
		});

		expect(opened).toStrictEqual(["first-unconstrained"]);
	});

	it("sets no cookie when the request never queries", async () => {
		const { database, opened } = fakeDatabase(AFTER_WRITE);
		withReadReplicas(database, COOKIE);

		const { response } = await runWithReadReplicas(request(), respond);

		expect(opened).toStrictEqual([]);
		expect(response.headers.get("set-cookie")).toBeNull();
	});

	it("leaves out Secure over plain http (local dev)", async () => {
		const { database } = fakeDatabase(AFTER_WRITE);
		const replicated = withReadReplicas(database, COOKIE);

		const { response } = await runWithReadReplicas(
			request(undefined, "http://localhost:3000/"),
			() => {
				replicated.prepare("select 1");
				return respond();
			}
		);

		expect(response.headers.get("set-cookie")).not.toContain("Secure");
	});

	it("copies a response whose headers are read-only", async () => {
		const { database } = fakeDatabase(AFTER_WRITE);
		const replicated = withReadReplicas(database, COOKIE);
		// Redirect responses have immutable headers, like fetch() responses.
		const locked = Response.redirect("https://ecoquery.eu/login", 302);

		const { response } = await runWithReadReplicas(request(), () => {
			replicated.prepare("select 1");
			return Promise.resolve({ response: locked });
		});

		expect(response).not.toBe(locked);
		expect(response.status).toBe(302);
		expect(response.headers.get("location")).toBe("https://ecoquery.eu/login");
		expect(response.headers.get("set-cookie")).toContain(AFTER_WRITE);
	});

	it("sends queries outside a request to the primary", () => {
		const { database, opened, queries } = fakeDatabase(AFTER_WRITE);
		withReadReplicas(database, COOKIE).prepare("select 1");

		expect(opened).toStrictEqual([]);
		expect(queries).toStrictEqual(["primary: select 1"]);
	});
});
