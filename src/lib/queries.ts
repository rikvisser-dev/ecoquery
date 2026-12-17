import type { QueryKey } from "@tanstack/react-query";
import {
	MutationCache,
	mutationOptions,
	QueryClient,
	queryOptions,
} from "@tanstack/react-query";

import type { AnalyticsEvent, EventProperties } from "#/lib/analytics";
import { captureError, track } from "#/lib/analytics";
import { usageEventProperties } from "#/lib/usage-event";
import {
	createApiToken,
	listApiTokens,
	revokeApiToken,
} from "#/server/api-tokens";
import { sendContactMessage } from "#/server/contact";
import { disconnectGitHub, getSignInMethods } from "#/server/sign-in-methods";
import {
	addManualEntry,
	deleteEntry,
	deleteMyUsage,
	getDashboard,
	getHistory,
	getSettings,
	saveRole,
	saveSettings,
} from "#/server/usage";

/*
 * Every read of signed-in data goes through TanStack Query, and every write is
 * a mutation that names the queries it changes. Route loaders fill the cache
 * with `ensureQueryData`, so pages render without waiting, and components read
 * it with `useSuspenseQuery`.
 */

declare module "@tanstack/react-query" {
	interface Register {
		mutationMeta: {
			/** Keys of the queries whose data the write changes. */
			invalidates?: readonly QueryKey[];
			/** Sent to analytics once the write has succeeded. */
			event?: AnalyticsEvent;
			/** What the event says about the write, from its variables. */
			eventProperties?: (variables: unknown) => EventProperties;
		};
	}
}

/**
 * How long fetched data counts as fresh. Within it, switching tabs reuses the
 * cache, and a page rendered on the server isn't fetched again in the browser.
 * After it, pages still show the cache at once and refresh in the background,
 * as they also do when the browser tab regains focus (agents may have logged
 * usage meanwhile).
 */
const FRESH_FOR_MS = 30_000;

/**
 * The cache behind one router: one per request on the server, so visitors
 * never share data, and one for the life of the page in the browser.
 */
export const createQueryClient = (): QueryClient =>
	new QueryClient({
		defaultOptions: { queries: { staleTime: FRESH_FOR_MS } },
		mutationCache: new MutationCache({
			// Queries a write changed refetch if a page shows them, and the
			// mutation stays pending until they have. Pages not on screen drop
			// their copy instead, so none can show data from before the write.
			onSuccess: (_data, variables, _onMutateResult, mutation, { client }) => {
				const {
					event,
					eventProperties,
					invalidates = [],
				} = mutation.meta ?? {};
				if (event) {
					track(event, eventProperties?.(variables));
				}
				return Promise.all(
					invalidates.map((queryKey) => {
						client.removeQueries({ queryKey, type: "inactive" });
						return client.invalidateQueries({ queryKey });
					})
				);
			},
			// Failed writes used to surface as unhandled rejections, which PostHog
			// records. Mutations catch them, so they're passed on here. PostHog
			// drops the browser's copies of errors the server already handled
			// (src/lib/server-error.ts), so this adds only failures the browser
			// alone saw, such as a lost connection.
			onError: (error) => captureError(error),
		}),
	});

/*
 * Keys start with what the data is, so a write can invalidate all of one kind,
 * then whose it is, so one account's cached data is never shown to the next
 * person who signs in on the same tab.
 */
const USAGE = ["usage"] as const;
const SETTINGS = ["settings"] as const;
const API_TOKENS = ["api-tokens"] as const;
const SIGN_IN_METHODS = ["sign-in-methods"] as const;

/** Totals and breakdowns behind the Overview and Insights tabs. */
export const dashboardQuery = (userId: string) =>
	queryOptions({
		queryKey: [...USAGE, userId, "dashboard"],
		queryFn: async () => {
			// Fixed together with the data, so a page rendered on the server and
			// the browser that takes it over agree on "this month".
			const now = new Date();
			return {
				...(await getDashboard()),
				month: now.toISOString().slice(0, 7),
				day: now.getUTCDate(),
			};
		},
	});

/** One page of entries logged by hand or by agents, optionally for one tool. */
export const historyQuery = (
	userId: string,
	search: { page: number; tool?: string }
) =>
	queryOptions({
		queryKey: [...USAGE, userId, "history", search],
		queryFn: () => getHistory({ data: search }),
	});

/** The grid and monthly budget chosen in Settings, and the role on Insights. */
export const settingsQuery = (userId: string) =>
	queryOptions({
		queryKey: [...SETTINGS, userId],
		queryFn: () => getSettings(),
	});

/** Tokens agents log usage with. */
export const apiTokensQuery = (userId: string) =>
	queryOptions({
		queryKey: [...API_TOKENS, userId],
		queryFn: () => listApiTokens(),
	});

/** Whether the account has a password, GitHub, or both to sign in with. */
export const signInMethodsQuery = (userId: string) =>
	queryOptions({
		queryKey: [...SIGN_IN_METHODS, userId],
		queryFn: () => getSignInMethods(),
	});

/** The `data` a server function takes. */
type DataOf<TServerFn> = TServerFn extends (options: {
	data: infer TData;
}) => unknown
	? TData
	: never;

export const addManualEntryMutation = mutationOptions({
	mutationFn: (entry: DataOf<typeof addManualEntry>) =>
		addManualEntry({ data: entry }),
	meta: {
		invalidates: [USAGE],
		event: "usage_logged",
		eventProperties: (entry) =>
			usageEventProperties({
				...(entry as DataOf<typeof addManualEntry>),
				source: "form",
			}),
	},
});

export const deleteEntryMutation = mutationOptions({
	mutationFn: (id: number) => deleteEntry({ data: { id } }),
	meta: { invalidates: [USAGE], event: "usage_entry_deleted" },
});

export const deleteMyUsageMutation = mutationOptions({
	mutationFn: () => deleteMyUsage(),
	meta: { invalidates: [USAGE], event: "usage_cleared" },
});

/** Changes no data on the site: the message is emailed. */
export const sendContactMessageMutation = mutationOptions({
	mutationFn: (message: DataOf<typeof sendContactMessage>) =>
		sendContactMessage({ data: message }),
	meta: { event: "contact_message_sent" },
});

/** Only carbon depends on the grid, and pages work that out from settings. */
export const saveSettingsMutation = mutationOptions({
	mutationFn: (settings: DataOf<typeof saveSettings>) =>
		saveSettings({ data: settings }),
	meta: { invalidates: [SETTINGS], event: "settings_saved" },
});

/** Only the wording of the insights depends on the role. */
export const saveRoleMutation = mutationOptions({
	mutationFn: (role: DataOf<typeof saveRole>["role"]) =>
		saveRole({ data: { role } }),
	meta: {
		invalidates: [SETTINGS],
		event: "role_saved",
		eventProperties: (role) => ({ role: String(role ?? "none") }),
	},
});

export const createApiTokenMutation = mutationOptions({
	mutationFn: (name: string) => createApiToken({ data: { name } }),
	meta: { invalidates: [API_TOKENS], event: "api_token_created" },
});

export const revokeApiTokenMutation = mutationOptions({
	mutationFn: (id: string) => revokeApiToken({ data: { id } }),
	meta: { invalidates: [API_TOKENS], event: "api_token_revoked" },
});

export const disconnectGitHubMutation = mutationOptions({
	mutationFn: () => disconnectGitHub(),
	meta: { invalidates: [SIGN_IN_METHODS], event: "github_disconnected" },
});
