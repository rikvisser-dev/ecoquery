import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { ErrorPage } from "./components/error-page";
import { NotFound } from "./components/not-found";
import { runInViewTransition } from "./lib/view-transition";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		defaultPreload: "intent",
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

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
