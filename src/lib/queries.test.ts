import type {
	MutationObserverOptions,
	QueryClient,
} from "@tanstack/react-query";
import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { listApiTokens } from "#/server/api-tokens";
import {
	deleteEntry,
	getDashboard,
	getHistory,
	getImports,
	getSettings,
} from "#/server/usage";
import { captureError } from "./analytics";
import { DEFAULT_GRID } from "./impact";
import {
	addManualEntryMutation,
	apiTokensQuery,
	createApiTokenMutation,
	createQueryClient,
	dashboardQuery,
	deleteEntryMutation,
	deleteImportMutation,
	deleteMyUsageMutation,
	historyQuery,
	importsQuery,
	revokeApiTokenMutation,
	saveImportMutation,
	saveSettingsMutation,
	settingsQuery,
} from "./queries";

// Server functions need the Workers runtime. Here each one answers with an
// empty object, unless a test says otherwise.
vi.mock("#/server/usage", () => {
	const empty = () => vi.fn(() => Promise.resolve({}));
	return {
		addManualEntry: empty(),
		deleteEntry: empty(),
		deleteImport: empty(),
		deleteMyUsage: empty(),
		getDashboard: empty(),
		getHistory: empty(),
		getImports: empty(),
		getSettings: empty(),
		saveImport: empty(),
		saveSettings: empty(),
	};
});
vi.mock("#/server/api-tokens", () => {
	const empty = () => vi.fn(() => Promise.resolve({}));
	return {
		createApiToken: empty(),
		listApiTokens: empty(),
		revokeApiToken: empty(),
	};
});
vi.mock("./analytics", () => ({ captureError: vi.fn() }));

afterEach(() => {
	vi.resetAllMocks();
	vi.useRealTimers();
});

const USER = "user-1";

/** What each tab loads, for one account. */
const QUERIES = {
	dashboard: dashboardQuery(USER),
	history: historyQuery(USER, { page: 1 }),
	imports: importsQuery(USER),
	settings: settingsQuery(USER),
	apiTokens: apiTokensQuery(USER),
};

type Tab = keyof typeof QUERIES;

/** The server function behind each tab's query. */
const SERVER_FNS = {
	dashboard: getDashboard,
	history: getHistory,
	imports: getImports,
	settings: getSettings,
	apiTokens: listApiTokens,
};

const USAGE_TABS: Tab[] = ["dashboard", "history", "imports"];

const EMPTY_DASHBOARD = {
	totals: { energyWh: 0, count: 0 },
	byMonth: [],
	byKind: [],
	byTool: [],
	byModel: [],
	recent: [],
	imports: [],
};

/** Runs every tab's route loader, as visiting each tab does. */
const visitEveryTab = (client: QueryClient) =>
	Promise.all([
		client.ensureQueryData(QUERIES.dashboard),
		client.ensureQueryData(QUERIES.history),
		client.ensureQueryData(QUERIES.imports),
		client.ensureQueryData(QUERIES.settings),
		client.ensureQueryData(QUERIES.apiTokens),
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
	},
	{
		write: "deleting an entry",
		save: (client) => mutate(client, deleteEntryMutation, 1),
		changes: USAGE_TABS,
	},
	{
		write: "importing chats",
		save: (client) =>
			mutate(client, saveImportMutation, {
				provider: "claude",
				fileName: "conversations.json",
				conversations: 1,
				days: [{ date: "2026-12-15", kind: "text-standard", count: 3 }],
			}),
		changes: USAGE_TABS,
	},
	{
		write: "deleting an import",
		save: (client) => mutate(client, deleteImportMutation, "import-1"),
		changes: USAGE_TABS,
	},
	{
		write: "clearing all usage",
		save: (client) => mutate(client, deleteMyUsageMutation, undefined),
		changes: USAGE_TABS,
	},
	{
		write: "saving settings",
		save: (client) =>
			mutate(client, saveSettingsMutation, {
				grid: DEFAULT_GRID,
				monthlyBudgetWh: null,
			}),
		changes: ["settings"],
	},
	{
		write: "making a token",
		save: (client) => mutate(client, createApiTokenMutation, "Laptop"),
		changes: ["apiTokens"],
	},
	{
		write: "revoking a token",
		save: (client) => mutate(client, revokeApiTokenMutation, "token-1"),
		changes: ["apiTokens"],
	},
];

describe("writes", () => {
	it.each(WRITES)(
		"after $write, the tabs it changed load fresh data, and only those",
		async ({ save, changes }) => {
			const client = createQueryClient();
			await visitEveryTab(client);
			await save(client);
			expect(await tabsFetchedOnNextVisit(client)).toEqual(changes);
		}
	);

	it("refetch the page on screen before they finish", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		// The overview is on screen
		const leave = new QueryObserver(client, QUERIES.dashboard).subscribe(
			() => undefined
		);
		vi.clearAllMocks();

		await mutate(client, deleteEntryMutation, 1);
		expect(getDashboard).toHaveBeenCalledTimes(1);
		// The overview is fresh now, so only the other usage tabs load again
		expect(await tabsFetchedOnNextVisit(client)).toEqual([
			"history",
			"imports",
		]);
		leave();
	});

	it("stay pending until the page on screen has its new data", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		const leave = new QueryObserver(client, QUERIES.dashboard).subscribe(
			() => undefined
		);
		let answer = (): void => undefined;
		const answered = new Promise<void>((resolve) => {
			answer = resolve;
		});
		vi.mocked(getDashboard).mockImplementationOnce(async () => {
			await answered;
			return EMPTY_DASHBOARD;
		});

		const deleting = mutate(client, deleteEntryMutation, 1);
		// Once for the first visit, once to refetch after the delete
		await vi.waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(2));
		expect(client.isMutating()).toBe(1);

		answer();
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
	});
});

describe("queries", () => {
	it("keep each account's data apart", async () => {
		const client = createQueryClient();
		await client.prefetchQuery(dashboardQuery("ann"));
		expect(client.getQueryData(dashboardQuery("ann").queryKey)).toBeDefined();
		expect(client.getQueryData(dashboardQuery("bob").queryKey)).toBeUndefined();
	});

	it("are served from the cache while fresh", async () => {
		const client = createQueryClient();
		await visitEveryTab(client);
		expect(await tabsFetchedOnNextVisit(client)).toEqual([]);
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
