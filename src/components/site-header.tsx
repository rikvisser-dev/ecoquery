import { Link, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";

import { useAfterSignOut } from "#/lib/after-sign-out";

/** Signed-in pages. Matched on the address so it flips in step with the other links. */
const FOOTPRINT_PATHS = [
	"/dashboard",
	"/insights",
	"/log",
	"/history",
	"/settings",
];

interface Props {
	user: { name: string; email: string } | null;
}

function NavLink({
	to,
	exact,
	active,
	children,
}: {
	to: "/" | "/methodology" | "/data" | "/reduce" | "/dashboard";
	exact?: boolean;
	/** Overrides the router's own match, for a link that stands for a whole section. */
	active?: boolean;
	children: string;
}) {
	return (
		<Link
			activeOptions={{ exact }}
			activeProps={{ className: "is-active" }}
			className={`nav-link ${active ? "is-active" : ""}`}
			to={to}
		>
			{({ isActive }) => (
				<>
					{children}
					{/* One indicator exists at a time, so it slides between links */}
					{Boolean(active ?? isActive) && (
						<span aria-hidden className="nav-indicator" />
					)}
				</>
			)}
		</Link>
	);
}

/** A strip under the header while the next page is loading. */
function NavProgress() {
	const loading = useRouterState({ select: (s) => s.status === "pending" });
	return loading ? <div aria-hidden className="nav-progress" /> : null;
}

export function SiteHeader({ user }: Props) {
	const afterSignOut = useAfterSignOut();
	// "My footprint" covers every signed-in page, not just the overview.
	const inFootprint = useRouterState({
		select: (s) => FOOTPRINT_PATHS.includes(s.location.pathname),
	});
	const signOut = useCallback(async () => {
		// Loaded on demand: the auth client is a sizeable library, and every
		// page would otherwise download it for this one button.
		const { authClient } = await import("#/lib/auth-client");
		await authClient.signOut();
		await afterSignOut();
	}, [afterSignOut]);

	return (
		<header className="site-header bg-paper sticky top-0 z-20 border-b-2">
			<div className="page-wrap flex flex-wrap items-center gap-x-9 gap-y-2 py-3.5">
				<Link
					className="flex items-baseline text-[25px] leading-none font-extrabold tracking-[-0.02em]"
					to="/"
				>
					EcoQuery
					<span aria-hidden className="blink bg-stamp ml-1 size-2" />
				</Link>
				<nav className="order-3 flex w-full flex-wrap gap-x-5 gap-y-1 sm:order-none sm:w-auto sm:gap-6">
					<NavLink exact to="/">
						The bill
					</NavLink>
					<NavLink to="/methodology">Methodology</NavLink>
					<NavLink to="/data">Data</NavLink>
					<NavLink to="/reduce">Using less</NavLink>
					{Boolean(user) && (
						<NavLink active={inFootprint} to="/dashboard">
							My footprint
						</NavLink>
					)}
				</nav>
				<div className="ml-auto flex items-center gap-5">
					{user ? (
						<>
							<span className="hidden text-xs sm:inline">{user.name}</span>
							<button className="btn-secondary" onClick={signOut} type="button">
								Sign out
							</button>
						</>
					) : (
						<>
							<Link className="nav-link" to="/login">
								Sign in
							</Link>
							<Link className="btn-primary mr-2" to="/signup">
								Sign up
							</Link>
						</>
					)}
				</div>
			</div>
			<NavProgress />
		</header>
	);
}
