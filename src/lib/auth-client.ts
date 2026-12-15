import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { createAuthClient } from "better-auth/react";
import { useCallback } from "react";

export const authClient = createAuthClient();

/**
 * Runs once the session has ended, by signing out or deleting the account:
 * reloads the session, goes home, then forgets the account's cached data.
 */
export const useAfterSignOut = (): (() => Promise<void>) => {
	const router = useRouter();
	const queryClient = useQueryClient();
	return useCallback(async () => {
		await router.invalidate();
		await router.navigate({ to: "/" });
		// Only once the signed-in pages are gone, so none of them refetches as a
		// signed-out visitor.
		queryClient.clear();
	}, [router, queryClient]);
};
