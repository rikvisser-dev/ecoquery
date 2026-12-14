import { TanStackDevtools } from "@tanstack/react-devtools";
import {
	createRootRoute,
	HeadContent,
	Link,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";

import { SiteHeader } from "#/components/site-header";
import { getSession } from "#/server/auth";
import appCss from "../styles.css?url";

/**
 * Runs before first paint: marks the first page of a browser session so the
 * arrival animation plays once.
 */
const HEAD_SCRIPT =
	'try{if(!sessionStorage.getItem("eq-seen")){sessionStorage.setItem("eq-seen","1");document.documentElement.classList.add("first-visit")}}catch(e){}';

export const Route = createRootRoute({
	beforeLoad: async () => ({ session: await getSession() }),
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "theme-color", content: "#f1efe4" },
			{ title: "EcoQuery: the environmental cost of AI" },
			{
				property: "og:title",
				content: "EcoQuery: the environmental cost of AI",
			},
			{
				property: "og:description",
				content:
					"What a prompt costs in energy, carbon and water, and what your own usage adds up to.",
			},
			{ property: "og:type", content: "website" },
			{ property: "og:site_name", content: "EcoQuery by RIVI software" },
			{ name: "author", content: "RIVI software" },
			{
				name: "description",
				content:
					"How much energy, carbon and water does AI use, and what does your own usage add up to?",
			},
		],
		links: [
			{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
			{ rel: "stylesheet", href: appCss },
		],
	}),
	shellComponent: RootDocument,
	component: RootLayout,
});

function RootLayout() {
	const { session } = Route.useRouteContext();
	return (
		<div className="flex min-h-screen flex-col">
			<SiteHeader user={session?.user ?? null} />
			<main className="flex-1">
				<Outlet />
			</main>
			<footer className="border-t-2">
				<div className="page-wrap caption flex flex-wrap justify-between gap-x-8 gap-y-2 py-4 pb-12">
					<span>EcoQuery is operated by RIVI software · Estimates, not measurements</span>
					<span className="flex flex-wrap gap-x-6 gap-y-2">
						<Link to="/privacy" className="link">
							Privacy
						</Link>
						<Link to="/methodology" className="link">
							Assumptions and sources →
						</Link>
					</span>
					<span className="w-full normal-case tracking-normal">
						Headline set in Climate Crisis by Helsingin Sanomat, a typeface
						drawn to melt as the years pass. Here it melts as the bill grows.
					</span>
				</div>
			</footer>
		</div>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: fixed string, no user input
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
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}
