import { useMutation } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCallback, useId, useRef, useState } from "react";

import { GitHubMark } from "#/components/github-button";
import { PixelIcon } from "#/components/pixel-icon";
import { useDismiss } from "#/components/use-popover";
import { useAfterSignOut } from "#/lib/after-sign-out";
import { NO_CAPTURE, track } from "#/lib/analytics";
import { initials } from "#/lib/initials";
import { SOURCE_REPO } from "#/lib/site";

/** Signed-in pages. Matched on the address so it flips in step with the other links. */
const FOOTPRINT_PATHS = new Set([
	"/dashboard",
	"/insights",
	"/log",
	"/history",
	"/settings",
	"/welcome",
]);

interface User {
	name: string;
	email: string;
}

interface Props {
	user: User | null;
}

type NavTarget = "/" | "/methodology" | "/data" | "/reduce" | "/dashboard";

interface NavItem {
	to: NavTarget;
	label: string;
	exact?: boolean;
}

/** The pages anyone can read, in the order both navigations list them. */
const PUBLIC_LINKS: readonly NavItem[] = [
	{ to: "/", label: "The bill", exact: true },
	{ to: "/methodology", label: "Methodology" },
	{ to: "/data", label: "Data" },
	{ to: "/reduce", label: "Using less" },
];

const NavLink = ({
	to,
	exact,
	active,
	children,
}: {
	to: NavTarget;
	exact?: boolean;
	/** Overrides the router's own match, for a link that stands for a whole section. */
	active?: boolean;
	children: string;
}) => (
	<Link
		activeOptions={{ exact }}
		activeProps={{ className: "is-active" }}
		aria-current={active ? "true" : undefined}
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

/** A row in the phone menu. The current page is marked with a square. */
const MenuLink = ({
	to,
	exact,
	active,
	onSelect,
	children,
}: {
	to: NavTarget;
	exact?: boolean;
	active?: boolean;
	onSelect: () => void;
	children: string;
}) => (
	<Link
		activeOptions={{ exact }}
		activeProps={{ className: "is-active" }}
		aria-current={active ? "true" : undefined}
		className={`menu-link ${active ? "is-active" : ""}`}
		onClick={onSelect}
		to={to}
	>
		{children}
		<PixelIcon name="chevron-right" />
	</Link>
);

/** A strip under the header while the next page is loading. */
const NavProgress = () => {
	const loading = useRouterState({ select: (s) => s.status === "pending" });
	return loading ? <div aria-hidden className="nav-progress" /> : null;
};

// Loaded on demand: the auth client is a sizeable library, and every page
// would otherwise download it for the sign-out button.
const loadAuthClient = () => import("#/lib/auth-client");

/**
 * Signs out, then goes home. A failure is reported by the query client and
 * leaves the button usable again.
 */
const useSignOut = () => {
	const afterSignOut = useAfterSignOut();
	const { isPending, mutate } = useMutation({
		mutationFn: async () => {
			const { authClient } = await loadAuthClient();
			const { error } = await authClient.signOut();
			if (error) {
				throw new Error(`Sign-out failed: ${error.message ?? error.status}`);
			}
			track("signed_out");
			await afterSignOut();
		},
	});
	return { pending: isPending, signOut: mutate };
};

/**
 * Open-and-close state for something that drops down from a trigger,
 * dismissed by a press or focus outside `root`, or by Escape.
 */
const useDisclosure = () => {
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const close = useCallback(() => setOpen(false), []);
	const toggle = useCallback(() => setOpen((was) => !was), []);
	useDismiss({ anchorRef: triggerRef, onDismiss: close, open, rootRef });
	return { close, open, rootRef, toggle, triggerRef };
};

/** Signed in, from tablets up: the account's initials, opening its links. */
const AccountMenu = ({ user }: { user: User }) => {
	const { close, open, rootRef, toggle, triggerRef } = useDisclosure();
	const { pending, signOut } = useSignOut();
	const panelId = useId();

	return (
		<div className="relative hidden md:block" ref={rootRef}>
			<button
				aria-controls={panelId}
				aria-expanded={open}
				className={`account-trigger ${NO_CAPTURE}`}
				onClick={toggle}
				ref={triggerRef}
				type="button"
			>
				<span aria-hidden className="avatar">
					{initials(user.name, user.email)}
				</span>
				<span className="max-w-[16ch] truncate max-lg:sr-only">
					{user.name}
				</span>
				<span className="sr-only">, account</span>
				<PixelIcon className="account-chevron" name="chevron-down" />
			</button>
			{open && (
				<div
					className="popover account-popover min-w-60"
					data-align="end"
					id={panelId}
				>
					<div className="account-panel">
						<div className={`border-b-2 px-3.5 py-3 ${NO_CAPTURE}`}>
							<p className="m-0 truncate font-bold">{user.name}</p>
							<p className="text-ink-soft m-0 truncate text-[11px]">
								{user.email}
							</p>
						</div>
						<ul className="m-0 list-none p-1">
							<li>
								<Link className="account-item" onClick={close} to="/dashboard">
									My footprint
								</Link>
							</li>
							<li>
								<Link className="account-item" onClick={close} to="/log">
									Log usage
								</Link>
							</li>
							<li>
								<Link className="account-item" onClick={close} to="/settings">
									Settings
								</Link>
							</li>
						</ul>
						<div className="border-t-2 p-1">
							<button
								className="account-item"
								disabled={pending}
								onClick={() => signOut()}
								type="button"
							>
								{pending ? "Signing out…" : "Sign out"}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};

/** The bottom of the phone menu: who is signed in, or ways in. */
const MenuAccount = ({
	user,
	onSelect,
}: {
	user: User | null;
	onSelect: () => void;
}) => {
	const { pending, signOut } = useSignOut();
	if (!user) {
		return (
			<div className="flex gap-4">
				<Link className="btn-secondary flex-1" onClick={onSelect} to="/login">
					Sign in
				</Link>
				<Link className="btn-primary flex-1" onClick={onSelect} to="/signup">
					Sign up
				</Link>
			</div>
		);
	}
	return (
		<div className="grid gap-4">
			<div className={`flex items-center gap-3 ${NO_CAPTURE}`}>
				<span aria-hidden className="avatar avatar-lg">
					{initials(user.name, user.email)}
				</span>
				<div className="min-w-0">
					<p className="m-0 truncate font-bold">{user.name}</p>
					<p className="data text-ink-soft m-0 truncate">{user.email}</p>
				</div>
			</div>
			<div className="flex gap-4">
				<Link
					className="btn-secondary flex-1"
					onClick={onSelect}
					to="/settings"
				>
					Settings
				</Link>
				<button
					className="btn-secondary flex-1"
					disabled={pending}
					// The menu stays open, saying so, until the session has ended
					onClick={() => signOut(undefined, { onSuccess: onSelect })}
					type="button"
				>
					{pending ? "Signing out…" : "Sign out"}
				</button>
			</div>
		</div>
	);
};

/** Phones only: a Menu button that drops every link down under the header. */
const MobileMenu = ({
	user,
	inFootprint,
}: {
	user: User | null;
	inFootprint: boolean;
}) => {
	const { close, open, rootRef, toggle, triggerRef } = useDisclosure();
	const panelId = useId();

	return (
		<div className="md:hidden" ref={rootRef}>
			<button
				aria-controls={panelId}
				aria-expanded={open}
				className="btn-secondary menu-button"
				onClick={toggle}
				ref={triggerRef}
				type="button"
			>
				<PixelIcon name={open ? "close" : "menu"} />
				<span className="max-[379px]:sr-only">Menu</span>
			</button>
			{open && (
				<div className="mobile-menu" id={panelId}>
					<div className="mobile-menu-scroll">
						<div className="page-wrap pt-2 pb-6">
							<nav aria-label="Main">
								<ul className="m-0 list-none p-0">
									{PUBLIC_LINKS.map((item) => (
										<li key={item.to}>
											<MenuLink
												exact={item.exact}
												onSelect={close}
												to={item.to}
											>
												{item.label}
											</MenuLink>
										</li>
									))}
									{Boolean(user) && (
										<li>
											<MenuLink
												active={inFootprint}
												onSelect={close}
												to="/dashboard"
											>
												My footprint
											</MenuLink>
										</li>
									)}
								</ul>
							</nav>
							<a
								className="menu-link"
								href={SOURCE_REPO.url}
								onClick={close}
								rel="noopener"
							>
								{/* ml-0 undoes the menu row pushing its icon to the right */}
								<GitHubMark className="ml-0 size-4" />
								Source code on GitHub
								<PixelIcon name="chevron-right" />
							</a>
							<div className="mt-6">
								<MenuAccount onSelect={close} user={user} />
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};

const Logo = (): ReactNode => (
	<Link
		className="flex shrink-0 items-baseline text-[22px] leading-none font-extrabold tracking-[-0.02em] min-[360px]:text-[25px]"
		to="/"
	>
		EcoQuery
		<span aria-hidden className="blink bg-stamp ml-1 size-2" />
	</Link>
);

export const SiteHeader = ({ user }: Props) => {
	// "My footprint" covers every signed-in page, not just the overview.
	const inFootprint = useRouterState({
		select: (s) => FOOTPRINT_PATHS.has(s.location.pathname),
	});

	return (
		<>
			<a className="skip-link" href="#main">
				Skip to content
			</a>
			<header className="site-header bg-paper sticky top-0 z-20 border-b-2">
				<div className="page-wrap flex h-full items-center gap-x-3 min-[360px]:gap-x-4 md:gap-x-8 lg:gap-x-10">
					<Logo />
					<nav
						aria-label="Main"
						className="hidden items-center gap-5 md:flex lg:gap-6"
					>
						{PUBLIC_LINKS.map((item) => (
							<NavLink exact={item.exact} key={item.to} to={item.to}>
								{item.label}
							</NavLink>
						))}
						{Boolean(user) && (
							<NavLink active={inFootprint} to="/dashboard">
								My footprint
							</NavLink>
						)}
					</nav>
					<div className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap min-[360px]:gap-3 md:gap-5">
						<a
							aria-label="Source code on GitHub"
							className="nav-link max-md:hidden"
							href={SOURCE_REPO.url}
							rel="noopener"
							title="Source code on GitHub"
						>
							<GitHubMark className="size-[18px]" />
						</a>
						{user ? (
							<AccountMenu user={user} />
						) : (
							<>
								<Link className="nav-link max-md:hidden" to="/login">
									Sign in
								</Link>
								<Link className="btn-primary mr-2" to="/signup">
									Sign up
								</Link>
							</>
						)}
						<MobileMenu inFootprint={inFootprint} user={user} />
					</div>
				</div>
				<NavProgress />
			</header>
		</>
	);
};
