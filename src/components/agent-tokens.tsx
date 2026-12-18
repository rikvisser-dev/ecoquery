import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useCallback, useId, useRef, useState } from "react";

import { CopyBlock } from "#/components/copy-block";
import { PixelIcon } from "#/components/pixel-icon";
import { agentSetupPrompt } from "#/lib/agent-setup-prompt";
import { NO_CAPTURE } from "#/lib/analytics";
import { focusOnMount } from "#/lib/focus-on-mount";
import { createApiTokenMutation, revokeApiTokenMutation } from "#/lib/queries";
import { CLI_PACKAGE } from "#/lib/site";
import type { listApiTokens } from "#/server/api-tokens";

type Token = Awaited<ReturnType<typeof listApiTokens>>[number];

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

const formatDate = (date: Date | string): string =>
	DATE_FORMAT.format(new Date(date));

/** A token just made, which is readable only until the box is closed */
interface Created {
	name: string;
	token: string;
}

/** The ways to connect an agent by hand, with the new token filled in. */
const ManualSetup = ({ origin, token }: { origin: string; token: string }) => {
	const mcpConfig = JSON.stringify(
		{
			mcpServers: {
				ecoquery: {
					type: "http",
					url: `${origin}/mcp`,
					headers: { Authorization: `Bearer ${token}` },
				},
			},
		},
		null,
		2
	);
	return (
		<div className="mt-5 grid gap-5">
			<CopyBlock
				hint="Claude Code logs every reply through a hook."
				label="Claude Code: log every reply automatically"
				trackAs="claude-code-hooks"
				text={[
					`npm install -g ${CLI_PACKAGE}`,
					"ecoquery login        # paste the token when asked",
					"ecoquery install claude-code",
				].join("\n")}
			/>
			<CopyBlock
				hint="Claude logs its own work through the EcoQuery MCP server, in every project. Use this or the commands above, not both, or each reply counts twice."
				label="Claude Code over MCP, instead of the hooks"
				trackAs="claude-code-mcp"
				text={`claude mcp add --transport http --scope user ecoquery ${origin}/mcp --header "Authorization: Bearer ${token}"`}
			/>
			<CopyBlock
				label="Cursor, Windsurf and others: mcp.json"
				trackAs="mcp-json"
				text={mcpConfig}
			/>
			<CopyBlock
				label="Anything else: HTTP"
				trackAs="http"
				text={`curl -X POST ${origin}/api/v1/usage \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "content-type: application/json" \\\n  -d '{"model": "gpt-5", "tool": "My agent"}'`}
			/>
		</div>
	);
};

/**
 * How to connect an agent with a token just made: the token, a prompt that
 * has the agent set itself up, and the setups by hand folded away. Settings
 * and the setup wizard both show it.
 */
export const AgentSetup = ({ token }: { token: string }) => {
	const { origin } = window.location;
	return (
		<>
			<CopyBlock label="Your token" text={token} trackAs="token" />
			<CopyBlock
				hint="Paste it into Claude Code, Codex, Cursor or another agent that can run commands or change its own settings. The agent sets itself up and tells you what it changed. The prompt holds your token, so only give it to your own agent."
				label="Easiest: paste this prompt into your agent"
				trackAs="agent-prompt"
				text={agentSetupPrompt({ origin, token })}
				wrap
			/>
			<details className="group border-t-2 border-dashed pt-4">
				<summary className="flex cursor-pointer list-none items-start gap-3 marker:hidden [&::-webkit-details-marker]:hidden">
					<PixelIcon
						className="mt-1 group-open:rotate-180"
						name="chevron-down"
					/>
					<span>
						<span className="block text-[13px] font-bold">
							Or set it up by hand
						</span>
						<span className="text-ink-soft block text-[11px]">
							Claude Code hooks, Claude Code over MCP, mcp.json for Cursor and
							others, or plain HTTP
						</span>
					</span>
				</summary>
				<ManualSetup origin={origin} token={token} />
			</details>
		</>
	);
};

/**
 * A token just made: the token itself, a prompt for the agent to set itself
 * up, and the manual setup folded away. Takes focus as it opens, so the
 * keyboard and screen readers land on it.
 */
const NewToken = ({
	created,
	onDone,
}: {
	created: Created;
	onDone: () => void;
}) => {
	const headingId = useId();
	return (
		<section aria-labelledby={headingId} className="bg-paper border-2">
			<p className="kicker bg-highlight m-0 border-b-2 px-4 py-2.5 [overflow-wrap:anywhere]">
				New token · {created.name}
			</p>
			<div className="grid gap-5 p-4 sm:p-5">
				<div>
					<h3
						className="m-0 text-[15px] font-bold"
						id={headingId}
						ref={focusOnMount}
						tabIndex={-1}
					>
						Set up your agent now
					</h3>
					<p className="text-ink-soft mt-1 mb-0 text-xs">
						The token is shown only this once. Copy it, or the prompt that holds
						it, before you close this.
					</p>
				</div>
				<AgentSetup token={created.token} />
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 pt-4">
					<button className="btn-secondary" onClick={onDone} type="button">
						Done
					</button>
					<span className="text-ink-soft text-[11px]">
						The token stays in your list until you revoke it.
					</span>
				</div>
			</div>
		</section>
	);
};

const TokenRow = ({ token }: { token: Token }) => {
	const [confirming, setConfirming] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const questionId = useId();
	const { mutate, isPending } = useMutation(revokeApiTokenMutation);
	const toggle = useCallback(() => setConfirming((open) => !open), []);
	const cancel = useCallback(() => {
		setConfirming(false);
		trigger.current?.focus();
	}, []);
	const revoke = useCallback(() => mutate(token.id), [token.id, mutate]);
	const used = token.lastUsedAt
		? `last used ${formatDate(token.lastUsedAt)}`
		: "not used yet";

	return (
		<li className="grid gap-2 border-b-2 px-3 py-2.5 last:border-b-0">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
				<span className="min-w-0 flex-1">
					<span
						className={`block font-bold [overflow-wrap:anywhere] ${NO_CAPTURE}`}
					>
						{token.name}
					</span>
					<span className="text-ink-soft block text-[11px] tabular-nums">
						{token.prefix}… · made {formatDate(token.createdAt)} · {used}
					</span>
				</span>
				<button
					aria-expanded={confirming}
					className="link text-[11px]"
					onClick={toggle}
					ref={trigger}
					type="button"
				>
					Revoke
				</button>
			</div>
			{confirming ? (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
					<span id={questionId}>
						Revoke it? Agents using it can&apos;t log any more.
					</span>
					<button
						aria-describedby={questionId}
						className="link decoration-stamp font-bold"
						disabled={isPending}
						onClick={revoke}
						type="button"
					>
						{isPending ? "Revoking…" : "Yes, revoke"}
					</button>
					<button className="link" onClick={cancel} type="button">
						Cancel
					</button>
				</div>
			) : null}
		</li>
	);
};

const TokenList = ({ tokens }: { tokens: Token[] }) => {
	if (tokens.length === 0) {
		return (
			<p className="m-0 border-2 border-dashed px-4 py-5 text-center text-xs">
				No tokens yet. Make one below to connect your first agent.
			</p>
		);
	}
	return (
		<div className="grid gap-2">
			<h3 className="m-0 text-[10.5px] font-normal tracking-[0.14em] uppercase">
				Your tokens ({tokens.length})
			</h3>
			<ul className="m-0 grid list-none border-2 p-0">
				{tokens.map((t) => (
					<TokenRow key={t.id} token={t} />
				))}
			</ul>
		</div>
	);
};

/** Settings → Agents: make and revoke the tokens agents log with. */
export const AgentTokens = ({ tokens }: { tokens: Token[] }) => {
	const [created, setCreated] = useState<Created | null>(null);
	const [error, setError] = useState<string | null>(null);
	const nameInput = useRef<HTMLInputElement>(null);
	const inputId = useId();
	const { mutate: create, isPending } = useMutation(createApiTokenMutation);

	const onSubmit = useCallback(
		(e: FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const form = e.currentTarget;
			const name = String(new FormData(form).get("name")).trim();
			if (!name) {
				return;
			}
			create(name, {
				onSuccess: ({ token }) => {
					form.reset();
					setError(null);
					setCreated({ name, token });
				},
				onError: (err) => setError(err.message || "Could not make it."),
			});
		},
		[create]
	);

	// Back to the form, ready for the next token
	const done = useCallback(() => {
		setCreated(null);
		nameInput.current?.focus();
	}, []);

	return (
		<div className="grid gap-6">
			<TokenList tokens={tokens} />

			<form method="post" onSubmit={onSubmit}>
				<div className="field">
					<label htmlFor={inputId}>New token name</label>
					<div className="flex flex-col gap-3 sm:flex-row">
						<input
							className="sm:flex-1"
							id={inputId}
							maxLength={60}
							name="name"
							placeholder="e.g. Claude Code on my laptop"
							ref={nameInput}
							required
						/>
						<button
							className="btn-primary tracking-normal normal-case"
							disabled={isPending}
							type="submit"
						>
							{isPending ? "Making…" : "Make a token"}
						</button>
					</div>
					{error !== null && (
						<span
							className="flex items-center gap-2 text-xs font-bold tracking-normal normal-case"
							role="alert"
						>
							<span aria-hidden className="bg-stamp size-2 shrink-0" />
							{error}
						</span>
					)}
				</div>
			</form>

			{created !== null && (
				// Keyed, so a second token opens a fresh box and takes focus again
				<NewToken created={created} key={created.token} onDone={done} />
			)}
		</div>
	);
};
