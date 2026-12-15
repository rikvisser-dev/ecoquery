import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { ErrorPage } from "./components/error-page";
import { NotFound } from "./components/not-found";
import { createQueryClient } from "./lib/queries";
import { runInViewTransition } from "./lib/view-transition";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
	const queryClient = createQueryClient();
	const router = createTanStackRouter({
		routeTree,
		context: { queryClient },
		scrollRestoration: true,
		defaultPreload: "intent",
		// Loaders run on every preload and hand over to the query cache, which
		// decides what is fresh (src/lib/queries.ts).
		defaultPreloadStaleTime: 0,
		// Pages change with the View Transitions API where the browser has it
		defaultViewTransition: true,
		defaultNotFoundComponent: NotFound,
		defaultErrorComponent: ErrorPage,
	});

	// The router's own version never handles the transition's `ready` promise,
	// so each transition the browser skipped (say, the tab went to the
	// background while a page loaded) reached error tracking as an unhandled
	// InvalidStateError. This keeps its rules for when to animate: per
	// navigation, then the default, and never for router.invalidate().
	router.startViewTransition = (update: () => Promise<void>) => {
		const wanted =
			router.shouldViewTransition ?? router.options.defaultViewTransition;
		router.shouldViewTransition = undefined;
		return wanted ? runInViewTransition(update) : update();
	};

	// Sends the queries a server render fetched along with the page, and wraps
	// the app in a QueryClientProvider.
	setupRouterSsrQueryIntegration({ router, queryClient });

	return router;
};

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
