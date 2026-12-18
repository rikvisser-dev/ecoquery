import { once } from "node:events";

import type {
	MutationObserverOptions,
	QueryClient,
} from "@tanstack/react-query";
import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import type * as ApiTokens from "#/server/api-tokens";
import { listApiTokens } from "#/server/api-tokens";
import type * as Contact from "#/server/contact";
import type * as SignInMethods from "#/server/sign-in-methods";
import { getSignInMethods } from "#/server/sign-in-methods";
import {
	deleteEntry,
	getDashboard,
	getHistory,
	getSettings,
} from "#/server/usage";
import type * as Usage from "#/server/usage";

import type { AnalyticsEvent } from "./analytics";
import { captureError, track } from "./analytics";
import { DEFAULT_GRID } from "./impact";
import {
	addManualEntryMutation,
	apiTokensQuery,
	createApiTokenMutation,
	createQueryClient,
	dashboardQuery,
	deleteEntryMutation,
	deleteMyUsageMutation,
	disconnectGitHubMutation,
	historyQuery,
	revokeApiTokenMutation,
	saveRoleMutation,
	saveSettingsMutation,
	sendContactMessageMutation,
	settingsQuery,
	signInMethodsQuery,
} from "./queries";

// Server functions need the Workers runtime. Here each one answers with an
// empty object, unless a test says otherwise.
const { answersEmpty } = vi.hoisted(() => ({
	answersEmpty: () => vi.fn<() => Promise<object>>(() => Promise.resolve({})),
}));

/**
 * A module's exports, typed loosely enough for stand-ins: a mock can't carry
 * the RPC details (url, method) a real server function has.
 */
type Stubbed<Module> = Record<keyof Module, unknown>;

vi.mock<Stubbed<typeof Usage>>(import("#/server/usage"), () => ({
	addManualEntry: answersEmpty(),
	deleteEntry: answersEmpty(),
	deleteMyUsage: answersEmpty(),
	getDashboard: answersEmpty(),
	getHistory: answersEmpty(),
	getSettings: answersEmpty(),
	saveRole: answersEmpty(),
	saveSettings: answersEmpty(),
}));
vi.mock<Stubbed<typeof ApiTokens>>(import("#/server/api-tokens"), () => ({
	createApiToken: answersEmpty(),
	listApiTokens: answersEmpty(),
	revokeApiToken: answersEmpty(),
}));
vi.mock<Stubbed<typeof Contact>>(import("#/server/contact"), () => ({
	sendContactMessage: answersEmpty(),
}));
vi.mock<Stubbed<typeof SignInMethods>>(
	import("#/server/sign-in-methods"),
	() => ({
		disconnectGitHub: answersEmpty(),
		getSignInMethods: answersEmpty(),
	})
);
vi.mock(import("./analytics"), () => ({
	captureError: vi.fn<typeof captureError>(),
	track: vi.fn<typeof track>(),
}));

const resetMocksAndTimers = () => {
	vi.resetAllMocks();
	vi.useRealTimers();
};

const USER = "user-1";

/** What each tab loads, for one account. */
const QUERIES = {
	dashboard: dashboardQuery(USER),
	history: historyQuery(USER, { page: 1 }),
	settings: settingsQuery(USER),
	apiTokens: apiTokensQuery(USER),
	signInMethods: signInMethodsQuery(USER),
};

type Tab = keyof typeof QUERIES;

/** The server function behind each tab's query. */
const SERVER_FNS = {
	dashboard: getDashboard,
	history: getHistory,
	settings: getSettings,
	apiTokens: listApiTokens,
	signInMethods: getSignInMethods,
};

const USAGE_TABS: Tab[] = ["dashboard", "history"];

const EMPTY_DASHBOARD = {
	totals: { energyWh: 0, count: 0 },
	byMonth: [],
	byKind: [],
	byTool: [],
	byModel: [],
	recent: [],
};

/** Runs every tab's route loader, as visiting each tab does. */
const visitEveryTab = (client: QueryClient) =>
	Promise.all([
		client.ensureQueryData(QUERIES.dashboard),
		client.ensureQueryData(QUERIES.history),
		client.ensureQueryData(QUERIES.settings),
		client.ensureQueryData(QUERIES.apiTokens),
		client.ensureQueryData(QUERIES.signInMethods),
	]);

/** Visits every tab again and returns the ones that asked the server. */
const tabsFetchedOnNextVisit = async (client: QueryClient): Promise<Tab[]> => {
	vi.clearAllMocks();
	await visitEveryTab(client);
	return (Object.keys(SERVER_FNS) as Tab[]).filter(
		(tab) => vi.mocked(SERVER_FNS[tab]).mock.calls.length > 0
	);
};

/** Runs a mutation the way useMutation does. */
const mutate = <TData, TVariables>(
	client: QueryClient,
	options: MutationObserverOptions<TData, Error, TVariables>,
	variables: NoInfer<TVariables>
): Promise<TData> => new MutationObserver(client, options).mutate(variables);

const WRITES: {
	write: string;
	save: (client: QueryClient) => Promise<unknown>;
	changes: Tab[];
	event: AnalyticsEvent;
}[] = [
	{
		write: "logging usage",
		save: (client) =>
			mutate(client, addManualEntryMutation, {
				date: "2026-12-15",
				tool: "Claude",
				kind: "text-standard",
				count: 3,
			}),
		changes: USAGE_TABS,
		event: "usage_logged",
	},
	{
		write: "deleting an entry",
		save: (client) => mutate(client, deleteEntryMutation, 1),
		changes: USAGE_TABS,
		event: "usage_entry_deleted",
	},
	{
		write: "clearing all usage",
		save: (client) => mutate(client, deleteMyUsageMutation, undefined),
		changes: USAGE_TABS,
		event: "usage_cleared",
	},
	{
		write: "saving settings",
		save: (client) =>
			mutate(client, saveSettingsMutation, {
				grid: DEFAULT_GRID,
				monthlyBudgetWh: null,
			}),
		changes: ["settings"],
		event: "settings_saved",
	},
	{
		write: "choosing a role",
		save: (client) => mutate(client, saveRoleMutation, "coding"),
		changes: ["settings"],
		event: "role_saved",
	},
	{
		write: "making a token",
		save: (client) => mutate(client, createApiTokenMutation, "Laptop"),
		changes: ["apiTokens"],
		event: "api_token_created",
	},
	{
		write: "revoking a token",
		save: (client) => mutate(client, revokeApiTokenMutation, "token-1"),
		changes: ["apiTokens"],
		event: "api_token_revoked",
	},
	{
		write: "disconnecting GitHub",
		save: (client) => mutate(client, disconnectGitHubMutation, undefined),
		changes: ["signInMethods"],
		event: "github_disconnected",
	},
	{
		write: "sending a contact message",
		save: (client) =>
			mutate(client, sendContactMessageMutation, {
				name: "Ada",
				email: "ada@example.com",
				topic: "question",
				message: "Hello",
				turnstileToken: "0.token",
			}),
		changes: [],
		event: "contact_message_sent",
	},
];

describe("writes", () => {
	afterEach(resetMocksAndTimers);

	it.each(WRITES)(
		"after $write, the tabs it changed load fresh data, and only those",
		async ({ save, changes }) => {
			const client = createQueryClient();
			await visitEveryTab(client);
			await save(client);
			await expect(tabsFetchedOnNextVisit(client)).resolves.toStrictEqual(
				changes
			);
		}
	);

	it.each(WRITES)(
		"after $write, analytics counts it as $event",
		async ({ save, event }) => {
			await save(createQueryClient());
			expect(track).toHaveBeenCalledOnce();
			expect(vi.mocked(track).mock.lastCall?.[0]).toBe(event);
		}
	);

	it("say where logged usage came from, its kind and tool, but never the note", async () => {
		await mutate(createQueryClient(), addManualEntryMutation, {
			date: "2026-12-15",
			tool: "Claude",
			kind: "text-standard",
			count: 3,
			note: "a private note",
		});
		expect(track).toHaveBeenCalledExactlyOnceWith("usage_logged", {
			source: "form",
			kind: "text-standard",
			count: 3,
			tool: "Claude",
			model: "none",
		});
	});

	it("say which role was chosen", async () => {
		await mutate(createQueryClient(), saveRoleMutation, "coding");
		expect(track).toHaveBeenCalledExactlyOnceWith("role_saved", {
			role: "coding",
		});
	});

	it("refetch the page on screen before they finish", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		// The overview is on screen
		const leave = new QueryObserver(client, QUERIES.dashboard).subscribe(
			() => {}
		);
		vi.clearAllMocks();

		await mutate(client, deleteEntryMutation, 1);
		expect(getDashboard).toHaveBeenCalledOnce();
		// The overview is fresh now, so only the other usage tab loads again
		await expect(tabsFetchedOnNextVisit(client)).resolves.toStrictEqual([
			"history",
		]);
		leave();
	});

	it("stay pending until the page on screen has its new data", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		const leave = new QueryObserver(client, QUERIES.dashboard).subscribe(
			() => {}
		);
		const server = new EventTarget();
		vi.mocked(getDashboard).mockImplementationOnce(async () => {
			await once(server, "answer");
			return EMPTY_DASHBOARD;
		});

		const deleting = mutate(client, deleteEntryMutation, 1);
		// Once for the first visit, once to refetch after the delete
		await vi.waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(2));
		expect(client.isMutating()).toBe(1);

		server.dispatchEvent(new Event("answer"));
		await deleting;
		expect(client.isMutating()).toBe(0);
		leave();
	});

	it("are reported when they fail", async () => {
		// A failure only the browser sees; analytics drops copies of server errors
		const lostConnection = new TypeError("Failed to fetch");
		vi.mocked(deleteEntry).mockRejectedValueOnce(lostConnection);
		await expect(
			mutate(createQueryClient(), deleteEntryMutation, 1)
		).rejects.toThrow("Failed to fetch");
		expect(captureError).toHaveBeenCalledWith(lostConnection);
		expect(track).not.toHaveBeenCalled();
	});
});

describe("queries", () => {
	afterEach(resetMocksAndTimers);

	it("keep each account's data apart", async () => {
		const client = createQueryClient();
		await client.prefetchQuery(dashboardQuery("ann"));
		expect(client.getQueryData(dashboardQuery("ann").queryKey)).toBeDefined();
		expect(client.getQueryData(dashboardQuery("bob").queryKey)).toBeUndefined();
	});

	it("are served from the cache while fresh", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		await expect(tabsFetchedOnNextVisit(client)).resolves.toStrictEqual([]);
	});

	it("fix the dashboard's month and day along with its data", async () => {
		vi.useFakeTimers({
			now: new Date("2026-12-15T10:00:00Z"),
			toFake: ["Date"],
		});
		const data = await createQueryClient().fetchQuery(dashboardQuery(USER));
		expect(data).toMatchObject({ month: "2026-12", day: 15 });
	});
});
