import {
	createFileRoute,
	getRouteApi,
	Link,
	Outlet,
	redirect,
} from "@tanstack/react-router";

import { gridIntensity } from "#/lib/impact";
import { getSettings } from "#/server/usage";

export const Route = createFileRoute("/_authed")({
	beforeLoad: ({ context, location }) => {
		if (!context.session) {
			throw redirect({ to: "/login", search: { redirect: location.href } });
		}
		return { user: context.session.user };
	},
	loader: () => getSettings(),
	component: AuthedLayout,
});

const authed = getRouteApi("/_authed");

/** The signed-in user's saved preferences. */
export function useSettings() {
	return authed.useLoaderData();
}

/** gCO2e per kWh for the carbon assumption the user picked in Settings. */
export function useGridIntensity() {
	return gridIntensity(useSettings().grid);
}

const tabs = [
	{ to: "/dashboard", label: "Overview" },
	{ to: "/insights", label: "Insights" },
	{ to: "/log", label: "Log usage" },
	{ to: "/import", label: "Import chats" },
	{ to: "/history", label: "History" },
	{ to: "/settings", label: "Settings" },
] as const;

function AuthedLayout() {
	return (
		<div className="page-wrap pt-6 pb-10">
			<nav
				aria-label="My footprint"
				className="tabs-bar mb-12 flex gap-7 overflow-x-auto border-b-2 whitespace-nowrap"
			>
				{tabs.map((t) => (
					<Link
						activeProps={{ className: "is-active" }}
						className="tab"
						key={t.to}
						to={t.to}
					>
						{({ isActive }) => (
							<>
								{t.label}
								{Boolean(isActive) && (
									<span aria-hidden className="tab-indicator" />
								)}
							</>
						)}
					</Link>
				))}
			</nav>
			<Outlet />
		</div>
	);
}
