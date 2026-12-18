import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import type { SearchSchemaInput } from "@tanstack/react-router";
import {
	createFileRoute,
	getRouteApi,
	Link,
	useNavigate,
} from "@tanstack/react-router";
import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AgentSetup } from "#/components/agent-tokens";
import { CopyBlock } from "#/components/copy-block";
import { BudgetField, GridPicker } from "#/components/estimate-fields";
import { PixelIcon } from "#/components/pixel-icon";
import { track } from "#/lib/analytics";
import { budgetFrom, isValidBudget } from "#/lib/budget";
import type { InteractionKind } from "#/lib/impact";
import { formatEnergy, GRIDS, gridKey, INTERACTION_TYPES } from "#/lib/impact";
import { modelLabel } from "#/lib/models";
import type { AgentProgress, SetupStep, WizardStep } from "#/lib/onboarding";
import {
	agentProgress,
	nextStep,
	previousStep,
	SETUP_STEPS,
	WIZARD_STEPS,
} from "#/lib/onboarding";
import {
	apiTokensQuery,
	createApiTokenMutation,
	dashboardQuery,
	saveSettingsMutation,
} from "#/lib/queries";
import { choiceParam } from "#/lib/search-params";
import { CLI_PACKAGE } from "#/lib/site";

import { useSettings } from "../_authed";

/*
 * The setup wizard new accounts land in (src/lib/onboarding.ts): connect an
 * agent, import chat history, then pick a grid and budget. Each step is a
 * page of its own (?step=), so Back and Forward work.
 */

const welcome = getRouteApi("/_authed/welcome");

const useUserId = () => welcome.useRouteContext({ select: (c) => c.user.id });

/**
 * A token made in the wizard. It is readable only now, so it stays in memory
 * while the wizard is open, for the agent and history steps to share.
 */
interface MadeToken {
	id: string;
	name: string;
	token: string;
	/** Interactions logged when it was made, to tell new usage from old */
	usageCountAtStart: number;
}

interface TokenProps {
	made: MadeToken | null;
	onMade: (made: MadeToken) => void;
}

/** How often the agent step asks whether the agent has turned up */
const POLL_EVERY_MS = 3000;
/** How long it keeps asking before it stops and offers to look again */
const WATCH_FOR_MS = 10 * 60_000;

const STEP_LABELS: Record<SetupStep, string> = {
	agents: "Agents",
	history: "History",
	estimates: "Estimates",
};

const STEP_TEXT: Record<WizardStep, { title: string; intro: string }> = {
	agents: {
		title: "Connect your agents",
		intro:
			"Claude Code, Codex, Cursor and other agents can log their own use. For each reply or task they send a count, the model and the app's name, never your prompts, code or files.",
	},
	history: {
		title: "Add your chat history",
		intro:
			"ChatGPT and Claude can export everything you've asked them. The ecoquery CLI reads the export on your computer and sends only how many replies each day and model had, never the messages.",
	},
	estimates: {
		title: "Grid and budget",
		intro:
			"Two choices that change your numbers. You can change both later in Settings.",
	},
	done: {
		title: "You're all set",
		intro: "Here's what is set up so far, and where to go from here.",
	},
};

const IMPORT_COMMANDS = [
	`npm install -g ${CLI_PACKAGE}`,
	"ecoquery login        # paste your token when asked",
	"ecoquery import ~/Downloads/your-export.zip",
].join("\n");

const TIME = new Intl.DateTimeFormat("en-GB", { timeStyle: "short" });

/** When the token was first used, or null while it hasn't been. */
const firstUse = (
	tokens: { id: string; lastUsedAt: Date | string | null }[] | undefined,
	id: string
): Date | null => {
	const lastUsedAt = tokens?.find((t) => t.id === id)?.lastUsedAt;
	return lastUsedAt ? new Date(lastUsedAt) : null;
};

/** A logged entry in words: "1 × long or reasoning prompt from Claude Code (Claude Opus 4.5)" */
const describeUsage = (entry: {
	count: number;
	kind: string;
	model: string | null;
	tool: string;
}): string => {
	const kind =
		INTERACTION_TYPES[entry.kind as InteractionKind]?.label ?? entry.kind;
	const model = entry.model ? ` (${modelLabel(entry.model)})` : "";
	return `${entry.count} × ${kind.toLowerCase()} from ${entry.tool}${model}`;
};

/** True for a while after it starts, until `restart` starts it again. */
const useWatchWindow = (duration: number) => {
	const [until, setUntil] = useState(() => Date.now() + duration);
	const [watching, setWatching] = useState(true);
	useEffect(() => {
		const timer = setTimeout(() => setWatching(false), until - Date.now());
		return () => clearTimeout(timer);
	}, [until]);
	const restart = useCallback(() => {
		setWatching(true);
		setUntil(Date.now() + duration);
	}, [duration]);
	return { restart, watching };
};

/** One step in the stepper: the current one as text, the others as links. */
const StepTab = ({ step, current }: { step: SetupStep; current: boolean }) => {
	const label = (
		<>
			<span className="tabular-nums">{SETUP_STEPS.indexOf(step) + 1}</span>{" "}
			{STEP_LABELS[step]}
		</>
	);
	// Not a link: Link marks itself aria-current="page", and this is a step
	if (current) {
		return (
			<span aria-current="step" className="tab is-active block">
				{label}
				<span aria-hidden className="tab-indicator" />
			</span>
		);
	}
	return (
		<Link className="tab block" search={{ step }} to="/welcome">
			{label}
		</Link>
	);
};

/** The numbered steps, where the signed-in tabs usually are. */
const Stepper = ({ step }: { step: WizardStep }) => (
	<nav
		aria-label="Setup steps"
		className="tabs-bar mb-10 flex items-end gap-6 overflow-x-auto border-b-2 whitespace-nowrap sm:mb-12 sm:gap-7"
	>
		<ol className="m-0 flex list-none gap-6 p-0 sm:gap-7">
			{SETUP_STEPS.map((s) => (
				<li key={s}>
					<StepTab current={s === step} step={s} />
				</li>
			))}
		</ol>
		{/* On phones there's no room: the footer has it instead */}
		{step !== "done" && (
			<Link className="tab ml-auto hidden sm:block" to="/dashboard">
				Skip setup
			</Link>
		)}
	</nav>
);

/** Back on the left, the way on at the right. */
const StepFooter = ({
	step,
	children,
}: {
	step: WizardStep;
	children?: ReactNode;
}) => {
	const back = previousStep(step);
	return (
		<div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-4 border-t-2 pt-6">
			{back !== undefined && (
				<Link className="link text-xs" search={{ step: back }} to="/welcome">
					← Back
				</Link>
			)}
			{step !== "done" && (
				<Link className="link text-xs sm:hidden" to="/dashboard">
					Skip setup
				</Link>
			)}
			{Boolean(children) && (
				<div className="ml-auto flex flex-wrap items-center justify-end gap-x-5 gap-y-3">
					{children}
				</div>
			)}
		</div>
	);
};

/** On to the next step: a plain skip until the step's main action is done. */
const ContinueLink = ({
	step,
	ready,
}: {
	step: WizardStep;
	ready: boolean;
}) => (
	<Link
		className={ready ? "btn-primary mr-2" : "btn-secondary"}
		search={{ step: nextStep(step) }}
		to="/welcome"
	>
		{ready ? "Continue" : "Skip this step"}
	</Link>
);

const MakeTokenForm = ({
	defaultName,
	submitLabel,
	onMade,
}: {
	defaultName: string;
	submitLabel: string;
	onMade: (made: MadeToken) => void;
}) => {
	const userId = useUserId();
	const queryClient = useQueryClient();
	const {
		mutate: create,
		isPending,
		error,
	} = useMutation(createApiTokenMutation);

	const onSubmit = useCallback(
		(e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const name = String(new FormData(e.currentTarget).get("name")).trim();
			if (!name) {
				return;
			}
			create(name, {
				onSuccess: ({ id, token }) => {
					const usage = queryClient.getQueryData(
						dashboardQuery(userId).queryKey
					);
					onMade({
						id,
						name,
						token,
						usageCountAtStart: usage?.totals.count ?? 0,
					});
				},
			});
		},
		[create, onMade, queryClient, userId]
	);
	const label = isPending ? "Making it…" : submitLabel;

	return (
		<form className="grid max-w-md gap-5" method="post" onSubmit={onSubmit}>
			<label className="field">
				Token name
				<input defaultValue={defaultName} maxLength={60} name="name" required />
			</label>
			<div className="flex flex-wrap items-center gap-5">
				<button className="btn-primary" disabled={isPending} type="submit">
					{label}
				</button>
				{error !== null && (
					<span className="text-destructive text-xs" role="alert">
						{error.message || "Could not make a token. Try again."}
					</span>
				)}
			</div>
		</form>
	);
};

const StatusMark = ({ done, live }: { done: boolean; live: boolean }) => {
	if (done) {
		return (
			<span className="bg-ink text-paper grid size-7 shrink-0 place-items-center">
				<PixelIcon name="check" size={16} />
			</span>
		);
	}
	return (
		<span className="grid size-7 shrink-0 place-items-center border-2">
			{Boolean(live) && <span className="blink bg-stamp size-2.5" />}
		</span>
	);
};

/** Watches for the agent to use its token, then for its first logged usage. */
const AgentStatus = ({ made }: { made: MadeToken }) => {
	const userId = useUserId();
	const { watching, restart } = useWatchWindow(WATCH_FOR_MS);
	// Each query stops asking once it has shown what it's waiting for. Polling
	// pauses while the browser tab is hidden.
	const tokens = useSuspenseQuery({
		...apiTokensQuery(userId),
		refetchInterval: (query) =>
			watching && firstUse(query.state.data, made.id) === null
				? POLL_EVERY_MS
				: false,
	});
	const usage = useSuspenseQuery({
		...dashboardQuery(userId),
		refetchInterval: (query) =>
			watching &&
			(query.state.data?.totals.count ?? 0) <= made.usageCountAtStart
				? POLL_EVERY_MS
				: false,
	});
	const { refetch: refetchTokens } = tokens;
	const { refetch: refetchUsage } = usage;
	const lookAgain = useCallback(() => {
		restart();
		refetchTokens();
		refetchUsage();
	}, [restart, refetchTokens, refetchUsage]);

	const usedAt = firstUse(tokens.data, made.id);
	const progress: AgentProgress = agentProgress({
		tokenUsed: usedAt !== null,
		usageCount: usage.data.totals.count,
		usageCountAtStart: made.usageCountAtStart,
	});
	const entry = usage.data.recent.find((e) => e.source === "agent");

	let heading = "Waiting for your agent";
	let detail =
		"Paste the prompt into your agent. This changes by itself once the agent uses the token.";
	if (progress === "logging") {
		heading = "Logging";
		detail = entry
			? `First usage in: ${describeUsage(entry)}.`
			: "Usage is coming in.";
	} else if (progress === "connected") {
		heading = "Connected";
		const firstUsed = `Your agent first used the token${usedAt ? ` at ${TIME.format(usedAt)}` : ""}.`;
		detail = watching
			? `${firstUsed} Its first logged reply will show here. Restart the agent if it asked you to.`
			: `${firstUsed} Its replies will show on your Overview once it logs them.`;
	} else if (!watching) {
		heading = "No sign of your agent yet";
		detail =
			"Check its reply for errors. Agents that add a server often need a restart before they connect.";
	}

	// The finish line gets the highlight colour, with full ink for contrast
	const logging = progress === "logging";
	return (
		<div
			className={`panel flex items-start gap-4 p-5 ${logging ? "bg-highlight" : ""}`}
		>
			<StatusMark
				done={progress !== "waiting"}
				live={watching && progress === "waiting"}
			/>
			<div className="min-w-0">
				<output className="block">
					<span className="block font-bold">{heading}</span>
					<span
						className={`mt-1 block text-xs ${logging ? "text-ink" : "text-ink-soft"}`}
					>
						{detail}
					</span>
				</output>
				{!watching && progress !== "logging" && (
					<button
						className="link mt-3 text-xs"
						onClick={lookAgain}
						type="button"
					>
						Check again
					</button>
				)}
			</div>
		</div>
	);
};

const AgentsStep = ({ made, onMade }: TokenProps) => {
	const userId = useUserId();
	const { data: tokens } = useSuspenseQuery(apiTokensQuery(userId));

	return (
		<>
			{made === null ? (
				<div className="grid gap-5">
					<p className="m-0 max-w-xl">
						Make a token and you get a prompt to paste into your agent. The
						agent sets itself up and tells you what it changed, and this page
						shows when it connects.
					</p>
					<MakeTokenForm
						defaultName="My agents"
						onMade={onMade}
						submitLabel="Make my setup prompt"
					/>
					{tokens.length > 0 && (
						<p className="text-ink-soft m-0 text-xs">
							You have {tokens.length}{" "}
							{tokens.length === 1 ? "token" : "tokens"} already. A new one for
							each computer or agent lets you revoke them one at a time under{" "}
							<Link className="link text-ink" hash="agents" to="/settings">
								Settings → Agents
							</Link>
							.
						</p>
					)}
				</div>
			) : (
				<div className="grid gap-8">
					<AgentStatus made={made} />
					<div className="grid gap-5">
						<p className="text-ink-soft m-0 text-xs">
							The token is shown only this once. Copy it, or the prompt that
							holds it, before you leave this page.
						</p>
						<AgentSetup token={made.token} />
					</div>
				</div>
			)}
			<StepFooter step="agents">
				<ContinueLink ready={made !== null} step="agents" />
			</StepFooter>
		</>
	);
};

const HistoryStep = ({ made, onMade }: TokenProps) => (
	<>
		<div className="grid gap-8">
			<section>
				<h2 className="m-0 text-[10.5px] font-normal tracking-[0.14em] uppercase">
					Ask for your export
				</h2>
				<ul className="m-0 mt-3 grid list-none gap-2 p-0">
					<li>
						<strong>ChatGPT:</strong> Settings → Data controls → Export data
					</li>
					<li>
						<strong>Claude:</strong> Settings → Privacy → Export data
					</li>
				</ul>
				<p className="text-ink-soft m-0 mt-3 text-xs">
					Both email you a link to download it. You can import it whenever it
					arrives, from this page or Settings → Your data.
				</p>
			</section>
			<CopyBlock
				hint="Importing from the same app again replaces its earlier import, so a newer export never counts twice. If Claude Code on this computer has the EcoQuery hooks, the CLI is already logged in: run only the last line."
				label="Then import it with the ecoquery CLI"
				text={IMPORT_COMMANDS}
			/>
			{made === null ? (
				<section className="grid gap-4">
					<h2 className="m-0 text-[10.5px] font-normal tracking-[0.14em] uppercase">
						Your token for ecoquery login
					</h2>
					<MakeTokenForm
						defaultName="ecoquery CLI"
						onMade={onMade}
						submitLabel="Make a token"
					/>
				</section>
			) : (
				<CopyBlock
					label="Your token for ecoquery login, shown only now"
					text={made.token}
				/>
			)}
		</div>
		<StepFooter step="history">
			<ContinueLink ready step="history" />
		</StepFooter>
	</>
);

const EstimatesStep = () => {
	const settings = useSettings();
	const navigate = useNavigate();
	const [grid, setGrid] = useState(() => gridKey(settings.grid));
	const [budgetText, setBudgetText] = useState(
		settings.monthlyBudgetWh ? String(settings.monthlyBudgetWh) : ""
	);
	const [error, setError] = useState<string | null>(null);
	const { mutate: save, isPending } = useMutation(saveSettingsMutation);

	const onSubmit = useCallback(
		(e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const budget = budgetFrom(budgetText);
			if (!isValidBudget(budget)) {
				setError("Budget must be a positive number.");
				return;
			}
			setError(null);
			const goOn = () => navigate({ search: { step: "done" }, to: "/welcome" });
			const unchanged =
				grid === gridKey(settings.grid) && budget === settings.monthlyBudgetWh;
			if (unchanged) {
				goOn();
				return;
			}
			save(
				{ grid, monthlyBudgetWh: budget },
				{
					onSuccess: goOn,
					onError: () => setError("Could not save. Try again."),
				}
			);
		},
		[budgetText, grid, navigate, save, settings]
	);

	return (
		<form className="grid gap-8" method="post" onSubmit={onSubmit}>
			<GridPicker onChange={setGrid} value={grid} />
			<BudgetField onChange={setBudgetText} value={budgetText} />
			<StepFooter step="estimates">
				{error !== null && (
					<span className="text-destructive text-xs" role="alert">
						{error}
					</span>
				)}
				<button className="btn-primary mr-2" disabled={isPending} type="submit">
					{isPending ? "Saving…" : "Save and continue"}
				</button>
			</StepFooter>
		</form>
	);
};

/** What is set up, printed as a receipt like the rest of the site's sums. */
const SetupReceipt = ({
	rows,
}: {
	rows: { label: string; value: string }[];
}) => (
	<div className="printer">
		<div className="printer-slot">
			<i />
		</div>
		<div className="printer-feed">
			<div className="slip">
				<div className="slip-shadow zig" />
				<div className="receipt zig">
					<div className="receipt-label flex justify-between">
						<span>EcoQuery</span>
						<span>Setup</span>
					</div>
					<hr />
					<dl className="m-0">
						{rows.map((row) => (
							<div className="receipt-row" key={row.label}>
								<dt>{row.label}</dt>
								<i />
								<dd className="m-0">
									<b>{row.value}</b>
								</dd>
							</div>
						))}
					</dl>
					<hr />
					<p className="m-0">Change any of it in Settings.</p>
					<div aria-hidden className="barcode" />
					<div aria-hidden className="stamp">
						READY
					</div>
				</div>
			</div>
		</div>
	</div>
);

/** What happens next, from what is set up. */
const nextMessage = (logged: number, connected: number): string => {
	if (logged > 0) {
		return "Your first usage is in, so your Overview has numbers to show. Anything your agents log from now on adds to them.";
	}
	if (connected > 0) {
		return "Your agents log by themselves from now on. The Overview fills in from their first logged reply.";
	}
	return "Nothing is coming in yet. Connect an agent or log usage by hand whenever you're ready.";
};

const DoneStep = ({ made }: { made: MadeToken | null }) => {
	const userId = useUserId();
	const settings = useSettings();
	const { data: tokens } = useSuspenseQuery(apiTokensQuery(userId));
	const { data: usage } = useSuspenseQuery(dashboardQuery(userId));
	const connected = tokens.filter((t) => t.lastUsedAt !== null).length;
	const logged = usage.totals.count;

	let agents = "None yet";
	if (connected > 0) {
		agents = `${connected} connected`;
	} else if (made !== null) {
		agents = "Waiting";
	}
	const budget = settings.monthlyBudgetWh;

	return (
		<>
			<div className="grid items-start gap-x-12 gap-y-8 sm:grid-cols-[minmax(0,300px)_1fr]">
				<SetupReceipt
					rows={[
						{ label: "Agents", value: agents },
						{
							label: "Logged",
							value: logged > 0 ? logged.toLocaleString() : "Nothing yet",
						},
						{
							label: "Grid",
							value: `${GRIDS[gridKey(settings.grid)].gPerKwh} g/kWh`,
						},
						{ label: "Budget", value: budget ? formatEnergy(budget) : "None" },
					]}
				/>
				<div className="grid justify-items-start gap-6 sm:pt-8">
					<p className="m-0">{nextMessage(logged, connected)}</p>
					<div className="flex flex-wrap items-center gap-4">
						<Link className="btn-primary mr-2" to="/dashboard">
							Go to my footprint
						</Link>
						<Link className="btn-secondary" to="/log">
							Log usage by hand
						</Link>
					</div>
				</div>
			</div>
			<StepFooter step="done" />
		</>
	);
};

const StepBody = ({
	step,
	made,
	onMade,
}: TokenProps & { step: WizardStep }) => {
	switch (step) {
		case "agents": {
			return <AgentsStep made={made} onMade={onMade} />;
		}
		case "history": {
			return <HistoryStep made={made} onMade={onMade} />;
		}
		case "estimates": {
			return <EstimatesStep />;
		}
		default: {
			return <DoneStep made={made} />;
		}
	}
};

const Welcome = () => {
	const { step } = welcome.useSearch();
	const [made, setMade] = useState<MadeToken | null>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const shownStep = useRef(step);

	// A new step moves focus to its heading, so screen readers announce it and
	// the keyboard starts from the top. Not on arrival, to leave the page's
	// first focus alone.
	// Each step is its own page, but pageviews lose the ?step= (analytics
	// strips query strings), so the step is sent on its own.
	useEffect(() => {
		track("setup_step_viewed", { step });
	}, [step]);

	useEffect(() => {
		if (shownStep.current === step) {
			return;
		}
		shownStep.current = step;
		headingRef.current?.focus();
	}, [step]);

	const { title, intro } = STEP_TEXT[step];
	return (
		<div>
			<Stepper step={step} />
			<div className="max-w-2xl">
				<h1
					className="display m-0 text-5xl outline-none sm:text-6xl"
					ref={headingRef}
					tabIndex={-1}
				>
					{title}
				</h1>
				<p className="text-ink-soft mt-5 mb-10">{intro}</p>
				<StepBody made={made} onMade={setMade} step={step} />
			</div>
		</div>
	);
};

export const Route = createFileRoute("/_authed/welcome")({
	// Links may leave the step out; anything that isn't one starts at the top.
	validateSearch: (search: { step?: WizardStep } & SearchSchemaInput) => ({
		step: choiceParam(search.step, WIZARD_STEPS, "agents"),
	}),
	loader: async ({ context }) => {
		await Promise.all([
			context.queryClient.ensureQueryData(apiTokensQuery(context.user.id)),
			context.queryClient.ensureQueryData(dashboardQuery(context.user.id)),
		]);
	},
	head: () => ({ meta: [{ title: "Set up · EcoQuery" }] }),
	component: Welcome,
});
