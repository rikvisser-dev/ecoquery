import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import type { FormEvent, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { AgentTokens } from "#/components/agent-tokens";
import { Checkbox } from "#/components/checkbox";
import { CopyBlock } from "#/components/copy-block";
import { BudgetField, GridPicker } from "#/components/estimate-fields";
import { GitHubButton, useLeaveForGitHub } from "#/components/github-button";
import { PasswordField } from "#/components/password-field";
import { RecordingsSwitch } from "#/components/recordings-banner";
import { useAfterSignOut } from "#/lib/after-sign-out";
import { NO_CAPTURE, track } from "#/lib/analytics";
import { authClient } from "#/lib/auth-client";
import { budgetFrom, isValidBudget } from "#/lib/budget";
import { focusOnMount } from "#/lib/focus-on-mount";
import { githubErrorMessage } from "#/lib/github-errors";
import type { GridKey } from "#/lib/impact";
import { gridKey } from "#/lib/impact";
import {
	apiTokensQuery,
	deleteMyUsageMutation,
	disconnectGitHubMutation,
	saveSettingsMutation,
	signInMethodsQuery,
} from "#/lib/queries";
import { textParam } from "#/lib/search-params";
import { CLI_PACKAGE } from "#/lib/site";

import { useSettings } from "../_authed";

/** The page's sections, in order. Other pages link to #agents and #your-data. */
const SECTIONS = [
	{ id: "estimates", label: "Estimates" },
	{ id: "agents", label: "Agents" },
	{ id: "your-data", label: "Your data" },
	{ id: "privacy", label: "Privacy" },
	{ id: "account", label: "Account" },
	{ id: "danger-zone", label: "Danger zone" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const FIRST_SECTION: SectionId = "estimates";
const LAST_SECTION: SectionId = "danger-zone";

/** A section counts as the one being read once its top is this far up the window */
const READING_LINE = 0.3;
/** Leeway, in px, in telling that the page is scrolled to its end */
const END_SLACK_PX = 2;

/**
 * The section being read: the last whose top has passed the reading line, or
 * the last of all once the page can't scroll further, as it may never reach
 * the line.
 */
const sectionInView = (): SectionId => {
	const { innerHeight, scrollY } = window;
	const atEnd =
		scrollY > 0 &&
		innerHeight + scrollY >=
			document.documentElement.scrollHeight - END_SLACK_PX;
	if (atEnd) {
		return LAST_SECTION;
	}
	let current: SectionId = FIRST_SECTION;
	for (const { id } of SECTIONS) {
		const top = document.querySelector(`#${id}`)?.getBoundingClientRect().top;
		if (top !== undefined && top <= innerHeight * READING_LINE) {
			current = id;
		}
	}
	return current;
};

/** Follows scrolling, at most once a frame, to tell which section is in view. */
const useSectionInView = (): SectionId => {
	const [current, setCurrent] = useState<SectionId>(FIRST_SECTION);
	useEffect(() => {
		let frame = 0;
		const update = () => {
			frame = 0;
			setCurrent(sectionInView());
		};
		const schedule = () => {
			if (frame === 0) {
				frame = requestAnimationFrame(update);
			}
		};
		update();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
		};
	}, []);
	return current;
};

/**
 * Scrolls to a section and focuses its heading, as following a link to it
 * would, then puts it in the address through the router. A plain link to #id
 * makes the router redraw the page with the page-change wipe.
 */
const useJumpToSection = () => {
	const navigate = useNavigate();
	return useCallback(
		async (event: MouseEvent<HTMLAnchorElement>) => {
			const elsewhere =
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey;
			if (elsewhere) {
				return;
			}
			event.preventDefault();
			const id = event.currentTarget.hash.slice(1);
			// Smooth unless the visitor asks for reduced motion, as set in styles.css
			document.querySelector(`#${id}`)?.scrollIntoView();
			document
				.querySelector<HTMLElement>(`#${id}-title`)
				?.focus({ preventScroll: true });
			await navigate({
				hash: id,
				hashScrollIntoView: false,
				replace: true,
				resetScroll: false,
				to: "/settings",
				viewTransition: false,
			});
		},
		[navigate]
	);
};

const SectionLink = ({
	children,
	to,
}: {
	children: ReactNode;
	to: SectionId;
}) => {
	const jump = useJumpToSection();
	return (
		<a className="link" href={`#${to}`} onClick={jump}>
			{children}
		</a>
	);
};

/** The sections, marking the one in view as the page scrolls. */
const SectionNav = () => {
	const current = useSectionInView();
	const jump = useJumpToSection();
	return (
		<nav
			aria-label="Settings sections"
			className="lg:sticky lg:top-28 lg:self-start"
		>
			<p className="caption m-0 mb-3">On this page</p>
			<ul className="section-nav">
				{SECTIONS.map(({ id, label }) => (
					<li key={id}>
						<a
							aria-current={id === current ? "true" : undefined}
							href={`#${id}`}
							onClick={jump}
						>
							{label}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
};

const Panel = ({
	children,
	danger = false,
	description,
	id,
	title,
}: {
	children: ReactNode;
	/** Outlined in stamp, for what can't be undone */
	danger?: boolean;
	description: ReactNode;
	id: SectionId;
	title: string;
}) => (
	<section
		aria-labelledby={`${id}-title`}
		className={`panel ${danger ? "border-stamp" : ""}`}
		id={id}
	>
		<div className="px-5 pt-5 sm:px-7 sm:pt-6">
			<h2 className="display m-0 text-3xl" id={`${id}-title`} tabIndex={-1}>
				{title}
			</h2>
			<p className="text-ink-soft mt-2 mb-0 max-w-xl text-sm">{description}</p>
		</div>
		<div className="grid gap-7 px-5 pt-6 pb-7 sm:px-7">{children}</div>
	</section>
);

const SubHeading = ({
	children,
	note,
}: {
	children: ReactNode;
	note?: ReactNode;
}) => (
	<div>
		<h3 className="m-0 text-[15px] font-bold">{children}</h3>
		{note === undefined ? null : (
			<p className="text-ink-soft mt-1 mb-0 text-xs">{note}</p>
		)}
	</div>
);

type Status = { ok: boolean; text: string } | null;

/**
 * How the last save went. Always in the page, even when empty, so screen
 * readers announce each change to it.
 */
const StatusLine = ({
	className = "",
	status,
}: {
	className?: string;
	status: Status;
}) => (
	<output className={`flex items-center gap-2 text-xs font-bold ${className}`}>
		{status?.ok === false ? (
			<span aria-hidden className="bg-stamp size-2 shrink-0" />
		) : null}
		{status?.text}
	</output>
);

const Actions = ({ children }: { children: ReactNode }) => (
	<div className="flex flex-wrap items-center gap-x-5 gap-y-3">{children}</div>
);

const UNSAVED: Status = { ok: true, text: "Unsaved changes" };

/** Beside Save: how the save went, or else whether there is anything to save */
const estimateNote = ({
	dirty,
	pending,
	status,
}: {
	dirty: boolean;
	pending: boolean;
	status: Status;
}): Status => {
	if (pending) {
		return null;
	}
	if (status) {
		return status;
	}
	return dirty ? UNSAVED : null;
};

const EstimateForm = ({
	budget,
	grid: saved,
}: {
	budget: number | null;
	grid: string;
}) => {
	const savedGrid = gridKey(saved);
	const [grid, setGrid] = useState<GridKey>(savedGrid);
	const [budgetText, setBudgetText] = useState(budget ? String(budget) : "");
	const [status, setStatus] = useState<Status>(null);
	const { mutate: save, isPending } = useMutation(saveSettingsMutation);
	const value = budgetFrom(budgetText);
	const dirty = grid !== savedGrid || value !== budget;

	const onGrid = useCallback((next: GridKey) => {
		setGrid(next);
		setStatus(null);
	}, []);

	const onBudget = useCallback((text: string) => {
		setBudgetText(text);
		setStatus(null);
	}, []);

	const onSubmit = useCallback(
		(e: FormEvent) => {
			e.preventDefault();
			if (!isValidBudget(value)) {
				setStatus({ ok: false, text: "Budget must be a positive number." });
				return;
			}
			setStatus(null);
			save(
				{ grid, monthlyBudgetWh: value },
				{
					onSuccess: () => setStatus({ ok: true, text: "Saved ✓" }),
					onError: () =>
						setStatus({ ok: false, text: "Could not save. Try again." }),
				}
			);
		},
		[grid, save, value]
	);

	return (
		<form className="grid gap-7" method="post" onSubmit={onSubmit}>
			<GridPicker onChange={onGrid} value={grid} />
			<BudgetField onChange={onBudget} value={budgetText} />

			<Actions>
				<button className="btn-primary" disabled={isPending} type="submit">
					{isPending ? "Saving…" : "Save estimates"}
				</button>
				<StatusLine
					status={estimateNote({ dirty, pending: isPending, status })}
				/>
			</Actions>
		</form>
	);
};

const ProfileForm = ({
	name,
	onSaved,
}: {
	name: string;
	onSaved: () => void;
}) => {
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);
	const inputId = useId();
	const hintId = useId();
	const clearStatus = useCallback(() => setStatus(null), []);

	const onSubmit = useCallback(
		async (e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const next = String(new FormData(e.currentTarget).get("name")).trim();
			if (!next) {
				return;
			}
			setPending(true);
			const { error } = await authClient
				.updateUser({ name: next })
				.finally(() => setPending(false));
			if (error) {
				setStatus({ ok: false, text: error.message ?? "Could not save." });
				return;
			}
			setStatus({ ok: true, text: "Saved ✓" });
			onSaved();
		},
		[onSaved]
	);

	return (
		<form className="grid gap-5" method="post" onSubmit={onSubmit}>
			<SubHeading>Profile</SubHeading>
			<div className="field sm:max-w-md">
				<label htmlFor={inputId}>Name</label>
				<input
					aria-describedby={hintId}
					defaultValue={name}
					id={inputId}
					maxLength={80}
					name="name"
					onChange={clearStatus}
					required
				/>
				<span className="field-hint" id={hintId}>
					Shown in the header.
				</span>
			</div>
			<Actions>
				<button className="btn-primary" disabled={pending} type="submit">
					{pending ? "Saving…" : "Save name"}
				</button>
				<StatusLine status={status} />
			</Actions>
		</form>
	);
};

/**
 * Whether PostHog is told who this is. Saved as soon as it's ticked; the
 * session reloads, and the root route then forgets or identifies the person
 * in PostHog (setPerson in src/lib/analytics.ts).
 */
const AnalyticsAnonymity = ({
	anonymous,
	onSaved,
}: {
	anonymous: boolean;
	onSaved: () => Promise<void>;
}) => {
	const [checked, setChecked] = useState(anonymous);
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);

	const onChange = useCallback(
		async (next: boolean) => {
			setChecked(next);
			setPending(true);
			setStatus(null);
			const { error } = await authClient
				.updateUser({ analyticsAnonymous: next })
				.finally(() => setPending(false));
			if (error) {
				setChecked(!next);
				setStatus({ ok: false, text: error.message ?? "Could not save." });
				return;
			}
			await onSaved();
			track("analytics_anonymity_saved", { anonymous: next });
			setStatus({ ok: true, text: "Saved ✓" });
		},
		[onSaved]
	);

	return (
		<div className="grid gap-3">
			<SubHeading note="Signed in, your visits are tied to your account in our analytics, with your name and email, so we can see how people use EcoQuery over time. Tick this to keep them anonymous instead: we'll still count them, but not know they're yours.">
				Analytics
			</SubHeading>
			<Actions>
				<Checkbox
					checked={checked}
					name="analytics-anonymous"
					onChange={(next) => {
						if (!pending) {
							void onChange(next);
						}
					}}
				>
					Keep my analytics anonymous
				</Checkbox>
				<StatusLine status={status} />
			</Actions>
		</div>
	);
};

const PasswordForm = () => {
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);
	const clearStatus = useCallback(() => setStatus(null), []);

	const onSubmit = useCallback(async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = e.currentTarget;
		const data = new FormData(form);
		setPending(true);
		const { error } = await authClient
			.changePassword({
				currentPassword: String(data.get("current")),
				newPassword: String(data.get("next")),
				revokeOtherSessions: true,
			})
			.finally(() => setPending(false));
		if (error) {
			setStatus({ ok: false, text: error.message ?? "Could not change it." });
			return;
		}
		form.reset();
		setStatus({ ok: true, text: "Password changed ✓" });
	}, []);

	return (
		<form
			className="grid gap-5 border-t-2 border-dashed pt-7"
			method="post"
			onSubmit={onSubmit}
		>
			<SubHeading note="Changing it signs you out everywhere else.">
				Password
			</SubHeading>
			<div className="grid items-start gap-5 sm:grid-cols-2">
				<PasswordField
					autoComplete="current-password"
					label="Current password"
					name="current"
					onChange={clearStatus}
				/>
				<PasswordField
					autoComplete="new-password"
					hint="8 characters or more"
					label="New password"
					name="next"
					onChange={clearStatus}
				/>
			</div>
			<Actions>
				<button className="btn-primary" disabled={pending} type="submit">
					{pending ? "Changing…" : "Change password"}
				</button>
				<StatusLine status={status} />
			</Actions>
		</form>
	);
};

/** For accounts made with GitHub: a password comes through the reset email. */
const AddPassword = ({ email }: { email: string }) => {
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);

	const send = useCallback(async () => {
		setPending(true);
		const { error } = await authClient
			.requestPasswordReset({ email, redirectTo: "/reset-password" })
			.finally(() => setPending(false));
		setStatus(
			error
				? { ok: false, text: error.message ?? "Could not send it. Try again." }
				: { ok: true, text: "Sent ✓ The link works for one hour." }
		);
	}, [email]);

	return (
		<div className="grid gap-5 border-t-2 border-dashed pt-7">
			<SubHeading note="You sign in with GitHub. Add a password to sign in with your email address as well; we'll email you a link to choose one.">
				Password
			</SubHeading>
			<Actions>
				<button
					className="btn-primary"
					disabled={pending}
					onClick={send}
					type="button"
				>
					{pending ? "Sending…" : "Email me a link"}
				</button>
				<StatusLine status={status} />
			</Actions>
		</div>
	);
};

/** Back here from GitHub, at the Account section, after connecting it. */
const BACK_TO_ACCOUNT = "/settings#account";

const startConnecting = () =>
	authClient.linkSocial({
		provider: "github",
		callbackURL: BACK_TO_ACCOUNT,
		errorCallbackURL: BACK_TO_ACCOUNT,
	});

const githubNote = ({
	connected,
	email,
	password,
}: {
	connected: boolean;
	email: string;
	password: boolean;
}): string => {
	if (!connected) {
		return `Connect GitHub to sign in with it as well. GitHub has to give ${email} as your email address.`;
	}
	return password
		? "You can sign in with GitHub as well as your password."
		: "GitHub is how you sign in. To disconnect it, add a password first.";
};

const GitHubConnection = ({
	connected,
	email,
	errorCode,
	password,
}: {
	connected: boolean;
	email: string;
	/** The `error` connecting GitHub came back with */
	errorCode?: string;
	password: boolean;
}) => {
	const {
		error: githubError,
		leave,
		pending: leaving,
	} = useLeaveForGitHub(startConnecting, githubErrorMessage(errorCode));
	const [status, setStatus] = useState<Status>(null);
	const { mutate: disconnect, isPending } = useMutation(
		disconnectGitHubMutation
	);

	const onDisconnect = useCallback(() => {
		setStatus(null);
		disconnect(undefined, {
			onSuccess: () => setStatus({ ok: true, text: "Disconnected ✓" }),
			onError: (error) =>
				setStatus({
					ok: false,
					text: error.message || "Could not disconnect. Try again.",
				}),
		});
	}, [disconnect]);

	const shown =
		status ?? (githubError ? { ok: false, text: githubError } : null);

	return (
		<div className="grid gap-5 border-t-2 border-dashed pt-7">
			<SubHeading
				note={
					<span className={NO_CAPTURE}>
						{githubNote({ connected, email, password })}
					</span>
				}
			>
				GitHub
			</SubHeading>
			<Actions>
				{connected ? (
					<button
						className="btn-secondary"
						disabled={isPending || !password}
						onClick={onDisconnect}
						type="button"
					>
						{isPending ? "Disconnecting…" : "Disconnect GitHub"}
					</button>
				) : (
					<GitHubButton onClick={leave} pending={leaving}>
						Connect GitHub
					</GitHubButton>
				)}
				<StatusLine status={shown} />
			</Actions>
		</div>
	);
};

const IMPORT_COMMANDS = [
	`npm install -g ${CLI_PACKAGE}`,
	"ecoquery login",
	"ecoquery import ~/Downloads/your-export.zip",
].join("\n");

const EXPORT_COMMANDS = [
	"ecoquery export --output ecoquery-data.json",
	"ecoquery export --output ecoquery-usage.csv",
].join("\n");

/** A numbered step, numbered like the overview's ways to start */
const Step = ({ children, n }: { children: ReactNode; n: number }) => (
	<li className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-3">
		<span aria-hidden className="numeral text-3xl">
			{n}
		</span>
		<div className="grid min-w-0 gap-3 text-sm">{children}</div>
	</li>
);

const UsageImport = () => (
	<div className="grid gap-4">
		<SubHeading>Import a ChatGPT or Claude export</SubHeading>
		<ol className="m-0 grid list-none gap-4 p-0">
			<Step n={1}>
				<p className="m-0">
					Get the export from ChatGPT (Settings → Data controls → Export data)
					or Claude (Settings → Privacy → Export data).
				</p>
			</Step>
			<Step n={2}>
				<p className="m-0">
					Install the CLI, log in with a token from{" "}
					<SectionLink to="agents">Agents</SectionLink>, and import the file.
				</p>
				<CopyBlock label="In a terminal" text={IMPORT_COMMANDS} />
			</Step>
		</ol>
		<p className="text-ink-soft m-0 text-[11px]">
			The CLI reads the export on your computer and sends only how many
			responses each day and model had, never the messages. Importing from the
			same app again replaces its earlier import. <code>ecoquery imports</code>{" "}
			lists your imports and <code>ecoquery imports remove chatgpt</code>{" "}
			deletes one.
		</p>
	</div>
);

const UsageExport = () => (
	<div className="grid gap-4 border-t-2 border-dashed pt-7">
		<SubHeading note="JSON holds every entry, your imports and your settings; CSV holds the entries. An agent connected to the EcoQuery MCP server can export your usage too.">
			Export everything stored about your usage
		</SubHeading>
		<CopyBlock label="In a terminal" text={EXPORT_COMMANDS} />
	</div>
);

/**
 * Something that can't be undone: what it does beside the button that starts
 * it, and below them, once started, the confirmation.
 */
const DangerRow = ({
	action,
	children,
	description,
	title,
}: {
	action: ReactNode;
	children: ReactNode;
	description: string;
	title: string;
}) => (
	<div className="grid gap-4 border-t-2 border-dashed pt-7 first:border-t-0 first:pt-0">
		<div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
			<div className="min-w-0 flex-[1_1_16rem]">
				<SubHeading note={description}>{title}</SubHeading>
			</div>
			<div className="flex flex-wrap items-center gap-y-2">{action}</div>
		</div>
		{children}
	</div>
);

const CONFIRM_BOX =
	"border-stamp bg-paper grid gap-4 border-2 border-dashed p-4";

const ClearUsage = () => {
	const [confirming, setConfirming] = useState(false);
	const [status, setStatus] = useState<Status>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const questionId = useId();
	const { mutate: deleteUsage, isPending } = useMutation(deleteMyUsageMutation);

	const toggle = useCallback(() => {
		setStatus(null);
		setConfirming((open) => !open);
	}, []);
	const close = useCallback(() => {
		setConfirming(false);
		trigger.current?.focus();
	}, []);
	const clearAll = useCallback(() => {
		deleteUsage(undefined, {
			onSuccess: () => setStatus({ ok: true, text: "All usage data deleted." }),
			onError: () =>
				setStatus({ ok: false, text: "Could not delete. Try again." }),
			onSettled: close,
		});
	}, [close, deleteUsage]);

	return (
		<DangerRow
			action={
				<>
					<button
						aria-expanded={confirming}
						className="btn-danger"
						onClick={toggle}
						ref={trigger}
						type="button"
					>
						Clear usage data
					</button>
					{/* A margin rather than a gap, so that empty it takes no room
					    beside the button, yet stays in place for screen readers */}
					<StatusLine className="ml-4 empty:ml-0" status={status} />
				</>
			}
			description="Deletes every entry and import. Your account, settings and tokens stay."
			title="Clear usage data"
		>
			{confirming ? (
				<div className={CONFIRM_BOX}>
					<p className="m-0 text-sm font-bold" id={questionId}>
						Delete every entry and import? This can&apos;t be undone.
					</p>
					<div className="flex flex-wrap gap-3">
						<button
							aria-describedby={questionId}
							className="btn-danger"
							disabled={isPending}
							onClick={clearAll}
							type="button"
						>
							{isPending ? "Deleting…" : "Yes, delete it all"}
						</button>
						<button className="btn-secondary" onClick={close} type="button">
							Cancel
						</button>
					</div>
				</div>
			) : null}
		</DangerRow>
	);
};

/** Where a GitHub sign-in to confirm deleting the account comes back to. */
const BACK_TO_DELETE = "/settings?next=delete-account#danger-zone";

const signInToDelete = () =>
	authClient.signIn.social({
		provider: "github",
		callbackURL: BACK_TO_DELETE,
		errorCallbackURL: BACK_TO_DELETE,
	});

/**
 * Without a password, Better Auth deletes an account only for a session from
 * the last day. An older one signs in with GitHub again first.
 */
const SignInAgain = ({
	errorCode,
	onCancel,
}: {
	errorCode?: string;
	onCancel: () => void;
}) => {
	const {
		error: githubError,
		leave,
		pending: leaving,
	} = useLeaveForGitHub(signInToDelete, githubErrorMessage(errorCode));
	return (
		<div className={CONFIRM_BOX}>
			<p className="m-0 text-sm">
				You last signed in more than a day ago. Sign in with GitHub again to
				show it&apos;s you, and you&apos;ll come back here to finish.
			</p>
			<Actions>
				<GitHubButton onClick={leave} pending={leaving}>
					Sign in with GitHub again
				</GitHubButton>
				<button className="btn-secondary" onClick={onCancel} type="button">
					Cancel
				</button>
				<StatusLine
					status={githubError ? { ok: false, text: githubError } : null}
				/>
			</Actions>
		</div>
	);
};

const DeleteAccount = ({
	email,
	errorCode,
	hasPassword,
	onDeleted,
	returned,
}: {
	email: string;
	/** The `error` signing in again with GitHub came back with */
	errorCode?: string;
	hasPassword: boolean;
	onDeleted: () => void;
	/** Back from signing in again with GitHub to delete the account */
	returned: boolean;
}) => {
	const [open, setOpen] = useState(returned && !errorCode);
	const [needsSignIn, setNeedsSignIn] = useState(
		returned && Boolean(errorCode)
	);
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const questionId = useId();

	const toggle = useCallback(() => {
		setStatus(null);
		setNeedsSignIn(false);
		setOpen((was) => !was);
	}, []);
	const cancel = useCallback(() => {
		setOpen(false);
		setNeedsSignIn(false);
		trigger.current?.focus();
	}, []);

	const onSubmit = useCallback(
		async (e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const password = hasPassword
				? String(new FormData(e.currentTarget).get("password"))
				: undefined;
			setPending(true);
			const { error } = await authClient
				.deleteUser(password === undefined ? {} : { password })
				.finally(() => setPending(false));
			if (error?.code === "SESSION_EXPIRED") {
				setOpen(false);
				setNeedsSignIn(true);
				return;
			}
			if (error) {
				setStatus({
					ok: false,
					text: error.message ?? "Could not delete the account.",
				});
				return;
			}
			track("account_deleted");
			onDeleted();
		},
		[hasPassword, onDeleted]
	);

	return (
		<DangerRow
			action={
				<button
					aria-expanded={open || needsSignIn}
					className="btn-danger"
					onClick={toggle}
					ref={trigger}
					type="button"
				>
					Delete account
				</button>
			}
			description="Removes your account and all usage data for good."
			title="Delete account"
		>
			{needsSignIn ? (
				<SignInAgain errorCode={errorCode} onCancel={cancel} />
			) : null}
			{open ? (
				<form className={CONFIRM_BOX} method="post" onSubmit={onSubmit}>
					{hasPassword ? (
						<div className="sm:max-w-md">
							<PasswordField
								autoComplete="current-password"
								label="Confirm with your password"
								ref={focusOnMount}
							/>
						</div>
					) : (
						<p className="m-0 text-sm font-bold" id={questionId}>
							Delete the account for{" "}
							<span className={`[overflow-wrap:anywhere] ${NO_CAPTURE}`}>
								{email}
							</span>{" "}
							and all its usage data? This can&apos;t be undone.
						</p>
					)}
					<Actions>
						<button
							aria-describedby={hasPassword ? undefined : questionId}
							className="btn-danger"
							disabled={pending}
							type="submit"
						>
							{pending ? "Deleting…" : "Delete my account"}
						</button>
						<button className="btn-secondary" onClick={cancel} type="button">
							Cancel
						</button>
						<StatusLine status={status} />
					</Actions>
				</form>
			) : null}
		</DangerRow>
	);
};

const Settings = () => {
	const { user } = Route.useRouteContext();
	const { error, next } = Route.useSearch();
	const settings = useSettings();
	const { data: tokens } = useSuspenseQuery(apiTokensQuery(user.id));
	const { data: methods } = useSuspenseQuery(signInMethodsQuery(user.id));
	// Back from GitHub: errors from signing in again to delete the account go
	// to that, the rest to connecting GitHub.
	const deleting = next === "delete-account";
	const router = useRouter();
	// The name lives in the session, which the router loads
	const reloadSession = useCallback(() => router.invalidate(), [router]);
	const leave = useAfterSignOut();

	return (
		<div>
			<div className={`kicker ${NO_CAPTURE}`}>{user.email}</div>
			<h1 className="display mt-3 mb-10 text-5xl sm:text-6xl">Settings</h1>

			<div className="grid items-start gap-8 lg:grid-cols-[11rem_minmax(0,48rem)] lg:gap-12">
				<SectionNav />

				<div className="grid min-w-0 gap-8">
					<Panel
						description="These change how your numbers are worked out. Energy and water stay the same; only carbon depends on the grid."
						id="estimates"
						title="Estimates"
					>
						<EstimateForm
							budget={settings.monthlyBudgetWh}
							grid={settings.grid}
						/>
					</Panel>

					<Panel
						description="Let AI agents log their own usage. Make a token and paste the prompt you get into your agent; it sets itself up. A token can log, import and export your usage, but it can't see or change your account."
						id="agents"
						title="Agents"
					>
						<AgentTokens tokens={tokens} />
					</Panel>

					<Panel
						description="Bring in your ChatGPT or Claude history, or take everything stored about your usage with you, through the ecoquery CLI."
						id="your-data"
						title="Your data"
					>
						<UsageImport />
						<UsageExport />
					</Panel>

					<Panel
						description="What our analytics learns about you. Your notes, tokens and anything else you type are never part of it."
						id="privacy"
						title="Privacy"
					>
						<AnalyticsAnonymity
							anonymous={user.analyticsAnonymous}
							onSaved={reloadSession}
						/>
						<RecordingsSwitch
							heading={<SubHeading>Session recordings</SubHeading>}
						/>
					</Panel>

					<Panel
						description={
							<>
								You sign in with{" "}
								<strong
									className={`text-ink [overflow-wrap:anywhere] ${NO_CAPTURE}`}
								>
									{user.email}
								</strong>
								.
							</>
						}
						id="account"
						title="Account"
					>
						<ProfileForm name={user.name} onSaved={reloadSession} />
						{methods.password ? (
							<PasswordForm />
						) : (
							<AddPassword email={user.email} />
						)}
						<GitHubConnection
							connected={methods.github}
							email={user.email}
							errorCode={deleting ? undefined : error}
							password={methods.password}
						/>
					</Panel>

					<Panel
						danger
						description="Both of these are for good: there is no undo."
						id="danger-zone"
						title="Danger zone"
					>
						<ClearUsage />
						<DeleteAccount
							email={user.email}
							errorCode={deleting ? error : undefined}
							hasPassword={methods.password}
							onDeleted={leave}
							returned={deleting}
						/>
					</Panel>
				</div>
			</div>
		</div>
	);
};

export const Route = createFileRoute("/_authed/settings")({
	validateSearch: (
		search: Record<string, unknown>
	): { error?: string; next?: "delete-account" } => ({
		// Set by GitHub sign-ins that come back here
		error: textParam(search.error),
		next: search.next === "delete-account" ? "delete-account" : undefined,
	}),
	loader: async ({ context }) => {
		await Promise.all([
			context.queryClient.ensureQueryData(apiTokensQuery(context.user.id)),
			context.queryClient.ensureQueryData(signInMethodsQuery(context.user.id)),
		]);
	},
	head: () => ({ meta: [{ title: "Settings · EcoQuery" }] }),
	component: Settings,
});
