import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { ErrorPage } from "./components/error-page";
import { NotFound } from "./components/not-found";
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

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
