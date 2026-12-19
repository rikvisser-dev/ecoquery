import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtoolsPanel } from "@tanstack/react-query-devtools";
import {
	createRootRouteWithContext,
	HeadContent,
	Link,
	Outlet,
	Scripts,
	useRouter,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect } from "react";

import { GitHubMark } from "#/components/github-button";
import { RecordingsBanner } from "#/components/recordings-banner";
import { SiteHeader } from "#/components/site-header";
import {
	analyticsPerson,
	initAnalytics,
	setPerson,
	track,
} from "#/lib/analytics";
import { takeGitHubSignInEvent } from "#/lib/github-sign-in-event";
import { OPERATOR, SITE_META, SITE_NAME, SOURCE_REPO } from "#/lib/site";
import { getSession } from "#/server/auth";

import appCss from "../styles.css?url";

/**
 * Runs before first paint: marks the first page of a browser session so the
 * arrival animation plays once.
 */
const HEAD_SCRIPT =
	'try{if(!sessionStorage.getItem("eq-seen")){sessionStorage.setItem("eq-seen","1");document.documentElement.classList.add("first-visit")}}catch(e){}';

const NOT_FOUND_TITLE = `Page not found · ${SITE_NAME}`;

/** Given to every route by src/router.tsx. */
interface RouterContext {
	queryClient: QueryClient;
}

const RootLayout = () => {
	const { session } = Route.useRouteContext();
	const router = useRouter();
	const user = session?.user;
	const signedIn = Boolean(user);
	const { id, name, email, createdAt, analyticsAnonymous } = user ?? {};
	// Before PostHog starts, so its first pageview is already counted right
	useEffect(() => {
		setPerson(
			id && name !== undefined && email && createdAt
				? analyticsPerson({ id, name, email, createdAt, analyticsAnonymous })
				: null
		);
		initAnalytics();
	}, [id, name, email, createdAt, analyticsAnonymous]);
	// A GitHub sign-in comes back marked with its event (src/lib/github-sign-in-event.ts).
	// It is sent once and taken off the address, so reloading doesn't repeat it.
	useEffect(() => {
		const returned = takeGitHubSignInEvent(window.location.href);
		if (!returned) {
			return;
		}
		if (signedIn) {
			track(returned.event, { method: "github" });
		}
		void router.navigate({ href: returned.rest, replace: true });
	}, [router, signedIn]);
	return (
		<div className="flex min-h-screen flex-col">
			<SiteHeader user={session?.user ?? null} />
			<main className="flex-1" id="main">
				<Outlet />
			</main>
			<RecordingsBanner />
			<footer className="border-t-2">
				<div className="page-wrap caption flex flex-wrap justify-between gap-x-8 gap-y-2 py-4 pb-12">
					<span className="flex flex-col gap-y-2">
						<span>EcoQuery · Estimates, not measurements</span>
						<span>
							Created and operated by{" "}
							<a className="link" href={OPERATOR.url} rel="noopener">
								{OPERATOR.name}
							</a>{" "}
							· © {OPERATOR.since}
						</span>
					</span>
					<span className="flex flex-wrap gap-x-6 gap-y-2">
						<Link className="link" to="/contact">
							Contact
						</Link>
						<Link className="link" to="/privacy">
							Privacy
						</Link>
						<Link className="link" to="/terms">
							Terms
						</Link>
						<a className="link" href={SOURCE_REPO.url} rel="noopener">
							<GitHubMark className="mr-1.5 inline size-3.5 align-[-3px]" />
							Source code
						</a>
						<Link className="link" to="/methodology">
							Assumptions and sources →
						</Link>
					</span>
				</div>
			</footer>
		</div>
	);
};

const RootDocument = ({ children }: { children: React.ReactNode }) => (
	<html lang="en" suppressHydrationWarning>
		<head>
			<script
				// oxlint-disable-next-line react/no-danger -- fixed string, no user input
				dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }}
			/>
			<HeadContent />
		</head>
		<body>
			{children}
			<TanStackDevtools
				config={{ position: "bottom-right" }}
				plugins={[
					{
						name: "Tanstack Router",
						render: <TanStackRouterDevtoolsPanel />,
					},
					{
						name: "TanStack Query",
						render: <ReactQueryDevtoolsPanel />,
					},
				]}
			/>
			<Scripts />
		</body>
	</html>
);

export const Route = createRootRouteWithContext<RouterContext>()({
	beforeLoad: async () => ({ session: await getSession() }),
	head: ({ matches }) => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "theme-color", content: "#f1efe4" },
			// Every page sets its own title. When only this route matched, no
			// page has the URL and NotFound is showing.
			{ title: matches.length === 1 ? NOT_FOUND_TITLE : SITE_NAME },
			...SITE_META,
		],
		links: [
			{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
			{ rel: "stylesheet", href: appCss },
		],
	}),
	shellComponent: RootDocument,
	component: RootLayout,
});
