import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import type { ChangeEvent, FormEvent, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { AgentTokens } from "#/components/agent-tokens";
import { CopyBlock } from "#/components/copy-block";
import { NumberField } from "#/components/number-field";
import { PasswordField } from "#/components/password-field";
import { useAfterSignOut } from "#/lib/after-sign-out";
import { authClient } from "#/lib/auth-client";
import { describeBudget } from "#/lib/budget";
import { focusOnMount } from "#/lib/focus-on-mount";
import type { GridKey } from "#/lib/impact";
import { DEFAULT_GRID, GRIDS } from "#/lib/impact";
import {
	apiTokensQuery,
	deleteMyUsageMutation,
	saveSettingsMutation,
} from "#/lib/queries";
import { CLI_PACKAGE } from "#/lib/site";
import { useSettings } from "../_authed";

export const Route = createFileRoute("/_authed/settings")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(apiTokensQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "Settings · EcoQuery" }] }),
	component: Settings,
});

/** The page's sections, in order. Other pages link to #agents and #your-data. */
const SECTIONS = [
	{ id: "estimates", label: "Estimates" },
	{ id: "agents", label: "Agents" },
	{ id: "your-data", label: "Your data" },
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
	<span
		className={`flex items-center gap-2 text-xs font-bold ${className}`}
		role="status"
	>
		{status?.ok === false ? (
			<span aria-hidden className="bg-stamp size-2 shrink-0" />
		) : null}
		{status?.text}
	</span>
);

const Actions = ({ children }: { children: ReactNode }) => (
	<div className="flex flex-wrap items-center gap-x-5 gap-y-3">{children}</div>
);

const isGridKey = (key: string): key is GridKey => Object.hasOwn(GRIDS, key);

const GRID_KEYS = Object.keys(GRIDS).filter(isGridKey);

/** The dirtiest grid fills its bar; the others are drawn against it */
const MAX_G_PER_KWH = Math.max(...GRID_KEYS.map((key) => GRIDS[key].gPerKwh));

/** How far the budget's − and + buttons move it */
const BUDGET_STEP_WH = 10;

const UNSAVED: Status = { ok: true, text: "Unsaved changes" };

/** The budget box's text as a budget: null when empty, NaN when not a number */
const budgetFrom = (text: string): number | null =>
	text.trim() === "" ? null : Number(text);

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

/** One carbon assumption, with a bar for how dirty its grid is. */
const GridOption = ({
	checked,
	grid,
	onChange,
}: {
	checked: boolean;
	grid: GridKey;
	onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) => {
	const { gPerKwh, label, note } = GRIDS[grid];
	return (
		<label className="bg-card hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-stamp flex cursor-pointer items-center gap-4 border-b-2 px-3 py-2.5 last:border-b-0 has-[:focus-visible]:outline-3">
			<input
				checked={checked}
				className="sr-only"
				name="grid"
				onChange={onChange}
				type="radio"
				value={grid}
			/>
			<span className="min-w-0 flex-1">
				<span className="block font-bold">{label}</span>
				<span className="block text-[11px] opacity-75">{note}</span>
			</span>
			<span className="grid shrink-0 justify-items-end gap-1.5">
				<span className="text-[11px] tabular-nums">{gPerKwh} g/kWh</span>
				<span aria-hidden className="block h-1.5 w-16 bg-current/20">
					<span
						className="block h-full bg-current"
						style={{ width: `${(gPerKwh / MAX_G_PER_KWH) * 100}%` }}
					/>
				</span>
			</span>
		</label>
	);
};

const EstimateForm = ({
	budget,
	grid: saved,
}: {
	budget: number | null;
	grid: string;
}) => {
	const savedGrid = isGridKey(saved) ? saved : DEFAULT_GRID;
	const [grid, setGrid] = useState<GridKey>(savedGrid);
	const [budgetText, setBudgetText] = useState(budget ? String(budget) : "");
	const [status, setStatus] = useState<Status>(null);
	const { mutate: save, isPending } = useMutation(saveSettingsMutation);
	const hintId = useId();
	const value = budgetFrom(budgetText);
	const dirty = grid !== savedGrid || value !== budget;

	const onGrid = useCallback((e: ChangeEvent<HTMLInputElement>) => {
		const next = e.currentTarget.value;
		if (isGridKey(next)) {
			setGrid(next);
			setStatus(null);
		}
	}, []);

	const onBudget = useCallback((text: string) => {
		setBudgetText(text);
		setStatus(null);
	}, []);

	const onSubmit = useCallback(
		(e: FormEvent) => {
			e.preventDefault();
			if (value !== null && !(value > 0)) {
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
			<fieldset aria-describedby={hintId} className="m-0 min-w-0 border-0 p-0">
				<legend className="mb-1 p-0 text-[10.5px] tracking-[0.14em] uppercase">
					Carbon assumption
				</legend>
				<p className="text-ink-soft mt-0 mb-3 text-[11px]" id={hintId}>
					What counts is the grid feeding the data centre, not where you live,
					and providers rarely say. Pick the case you want to plan for.
				</p>
				<div className="grid border-2">
					{GRID_KEYS.map((key) => (
						<GridOption
							checked={grid === key}
							grid={key}
							key={key}
							onChange={onGrid}
						/>
					))}
				</div>
			</fieldset>

			<NumberField
				className="sm:max-w-sm"
				description={
					value !== null && value > 0
						? describeBudget(value)
						: "Leave empty for no budget."
				}
				label="Monthly energy budget, in Wh (optional)"
				min={1}
				onChange={onBudget}
				placeholder="e.g. 200"
				step={BUDGET_STEP_WH}
				value={budgetText}
			/>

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
			try {
				const { error } = await authClient.updateUser({ name: next });
				if (error) {
					setStatus({ ok: false, text: error.message ?? "Could not save." });
					return;
				}
				setStatus({ ok: true, text: "Saved ✓" });
				onSaved();
			} finally {
				setPending(false);
			}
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

const PasswordForm = () => {
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);
	const clearStatus = useCallback(() => setStatus(null), []);

	const onSubmit = useCallback(async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = e.currentTarget;
		const data = new FormData(form);
		setPending(true);
		try {
			const { error } = await authClient.changePassword({
				currentPassword: String(data.get("current")),
				newPassword: String(data.get("next")),
				revokeOtherSessions: true,
			});
			if (error) {
				setStatus({ ok: false, text: error.message ?? "Could not change it." });
				return;
			}
			form.reset();
			setStatus({ ok: true, text: "Password changed ✓" });
		} finally {
			setPending(false);
		}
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
						Delete every entry and import? This can't be undone.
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

const DeleteAccount = ({ onDeleted }: { onDeleted: () => void }) => {
	const [open, setOpen] = useState(false);
	const [status, setStatus] = useState<Status>(null);
	const [pending, setPending] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);

	const toggle = useCallback(() => {
		setStatus(null);
		setOpen((was) => !was);
	}, []);
	const cancel = useCallback(() => {
		setOpen(false);
		trigger.current?.focus();
	}, []);

	const onSubmit = useCallback(
		async (e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const password = String(new FormData(e.currentTarget).get("password"));
			setPending(true);
			try {
				const { error } = await authClient.deleteUser({ password });
				if (error) {
					setStatus({
						ok: false,
						text: error.message ?? "Could not delete the account.",
					});
					return;
				}
			} finally {
				setPending(false);
			}
			onDeleted();
		},
		[onDeleted]
	);

	return (
		<DangerRow
			action={
				<button
					aria-expanded={open}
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
			{open ? (
				<form className={CONFIRM_BOX} method="post" onSubmit={onSubmit}>
					<div className="sm:max-w-md">
						<PasswordField
							autoComplete="current-password"
							label="Confirm with your password"
							ref={focusOnMount}
						/>
					</div>
					<Actions>
						<button className="btn-danger" disabled={pending} type="submit">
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

function Settings() {
	const { user } = Route.useRouteContext();
	const settings = useSettings();
	const { data: tokens } = useSuspenseQuery(apiTokensQuery(user.id));
	const router = useRouter();
	// The name lives in the session, which the router loads
	const reloadSession = useCallback(() => router.invalidate(), [router]);
	const leave = useAfterSignOut();

	return (
		<div>
			<div className="kicker">{user.email}</div>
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
						description={
							<>
								You sign in with{" "}
								<strong className="text-ink [overflow-wrap:anywhere]">
									{user.email}
								</strong>
								.
							</>
						}
						id="account"
						title="Account"
					>
						<ProfileForm name={user.name} onSaved={reloadSession} />
						<PasswordForm />
					</Panel>

					<Panel
						danger
						description="Both of these are for good: there is no undo."
						id="danger-zone"
						title="Danger zone"
					>
						<ClearUsage />
						<DeleteAccount onDeleted={leave} />
					</Panel>
				</div>
			</div>
		</div>
	);
}
