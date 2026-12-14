import { Link, useRouter, useRouterState } from "@tanstack/react-router";

import { authClient } from "#/lib/auth-client";

/** Signed-in pages. Matched on the address so it flips in step with the other links. */
const FOOTPRINT_PATHS = [
	"/dashboard",
	"/log",
	"/import",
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
			to={to}
			className={`nav-link ${active ? "is-active" : ""}`}
			activeProps={{ className: "is-active" }}
			activeOptions={{ exact }}
		>
			{({ isActive }) => (
				<>
					{children}
					{/* One indicator exists at a time, so it slides between links */}
					{(active ?? isActive) && (
						<span className="nav-indicator" aria-hidden />
					)}
				</>
			)}
		</Link>
	);
}

/** A strip under the header while the next page is loading. */
function NavProgress() {
	const loading = useRouterState({ select: (s) => s.status === "pending" });
	return loading ? <div className="nav-progress" aria-hidden /> : null;
}

export function SiteHeader({ user }: Props) {
	const router = useRouter();
	// "My footprint" covers every signed-in page, not just the overview.
	const inFootprint = useRouterState({
		select: (s) => FOOTPRINT_PATHS.includes(s.location.pathname),
	});

	return (
		<header className="site-header sticky top-0 z-20 border-b-2 bg-paper">
			<div className="page-wrap flex flex-wrap items-center gap-x-9 gap-y-2 py-3.5">
				<Link
					to="/"
					className="flex items-baseline text-[25px] leading-none font-extrabold tracking-[-0.02em]"
				>
					EcoQuery
					<span aria-hidden className="blink ml-1 size-2 bg-stamp" />
				</Link>
				<nav className="order-3 flex w-full flex-wrap gap-x-5 gap-y-1 sm:order-none sm:w-auto sm:gap-6">
					<NavLink to="/" exact>
						The bill
					</NavLink>
					<NavLink to="/methodology">Methodology</NavLink>
					<NavLink to="/data">Data</NavLink>
					<NavLink to="/reduce">Using less</NavLink>
					{user && (
						<NavLink to="/dashboard" active={inFootprint}>
							My footprint
						</NavLink>
					)}
				</nav>
				<div className="ml-auto flex items-center gap-5">
					{user ? (
						<>
							<span className="hidden text-xs sm:inline">{user.name}</span>
							<button
								type="button"
								className="btn-secondary"
								onClick={async () => {
									await authClient.signOut();
									await router.invalidate();
									await router.navigate({ to: "/" });
								}}
							>
								Sign out
							</button>
						</>
					) : (
						<>
							<Link to="/login" className="nav-link">
								Sign in
							</Link>
							<Link to="/signup" className="btn-primary mr-2">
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
