import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

import { setSignedIn } from "#/lib/analytics";

/**
 * Runs once the session has ended, by signing out or deleting the account:
 * reloads the session, goes home, then forgets the account's cached data.
 */
export const useAfterSignOut = (): (() => Promise<void>) => {
	const router = useRouter();
	const queryClient = useQueryClient();
	return useCallback(async () => {
		setSignedIn(false);
		await router.invalidate();
		await router.navigate({ to: "/" });
		// Only once the signed-in pages are gone, so none of them refetches as a
		// signed-out visitor.
		queryClient.clear();
	}, [router, queryClient]);
};
