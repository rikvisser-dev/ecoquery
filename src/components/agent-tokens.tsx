import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { agentSetupPrompt } from "#/lib/agent-setup-prompt";
import { createApiTokenMutation, revokeApiTokenMutation } from "#/lib/queries";
import type { listApiTokens } from "#/server/api-tokens";

type Token = Awaited<ReturnType<typeof listApiTokens>>[number];

type Status = { ok: boolean; text: string } | null;

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

const formatDate = (date: Date | string | null): string =>
	date ? DATE_FORMAT.format(new Date(date)) : "never";

function CopyBlock({
	label,
	text,
	hint,
	wrap = false,
}: {
	label: string;
	text: string;
	hint?: string;
	/** Wrap long lines and cap the height, for prose such as a prompt. */
	wrap?: boolean;
}) {
	const [copied, setCopied] = useState(false);
	const copy = useCallback(async () => {
		await navigator.clipboard.writeText(text);
		setCopied(true);
	}, [text]);
	const layout = wrap
		? "max-h-72 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere]"
		: "overflow-x-auto whitespace-pre";
	return (
		<div className="grid gap-1.5">
			<div className="flex items-center justify-between gap-3">
				<span className="text-[10.5px] tracking-[0.14em] uppercase">
					{label}
				</span>
				<button className="link text-[11px]" onClick={copy} type="button">
					{copied ? "Copied ✓" : "Copy"}
				</button>
			</div>
			{hint !== undefined && (
				<p className="text-ink-soft m-0 text-[11px]">{hint}</p>
			)}
			<pre
				className={`bg-shade m-0 border-2 p-3 text-[11px] leading-relaxed ${layout}`}
			>
				{text}
			</pre>
		</div>
	);
}

/** A prompt for the agent to set itself up, and the manual setup, with the new token filled in. */
function SetupSteps({ token }: { token: string }) {
	const { origin } = window.location;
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
		<div className="grid gap-5">
			<CopyBlock label="Your token, shown only now" text={token} />
			<CopyBlock
				hint="Paste it into Claude Code, Codex, Cursor or another agent that can run commands or change its own settings. The agent sets itself up and tells you what it changed. The prompt holds your token, so only give it to your own agent."
				label="Easiest: paste this prompt into your agent"
				text={agentSetupPrompt({ origin, token })}
				wrap
			/>
			<h3 className="m-0 mt-3 border-t-2 pt-5 text-[10.5px] font-bold tracking-[0.14em] uppercase">
				Or set it up by hand
			</h3>
			<CopyBlock
				label="Claude Code: log every reply automatically"
				text={[
					"npm install -g @rivi-software/ecoquery",
					"ecoquery login        # paste the token when asked",
					"ecoquery install claude-code",
				].join("\n")}
			/>
			<CopyBlock
				hint="Claude logs its own work through the EcoQuery MCP server, in every project. Use this or the commands above, not both, or each reply counts twice."
				label="Claude Code over MCP, instead of the hooks"
				text={`claude mcp add --transport http --scope user ecoquery ${origin}/mcp --header "Authorization: Bearer ${token}"`}
			/>
			<CopyBlock
				label="Cursor, Windsurf and others: mcp.json"
				text={mcpConfig}
			/>
			<CopyBlock
				label="Anything else: HTTP"
				text={`curl -X POST ${origin}/api/v1/usage \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "content-type: application/json" \\\n  -d '{"model": "gpt-5", "tool": "My agent"}'`}
			/>
		</div>
	);
}

function TokenRow({ token }: { token: Token }) {
	const [confirming, setConfirming] = useState(false);
	const { mutate, isPending } = useMutation(revokeApiTokenMutation);
	const confirm = useCallback(() => setConfirming(true), []);
	const cancel = useCallback(() => setConfirming(false), []);
	const revoke = useCallback(() => mutate(token.id), [token.id, mutate]);
	return (
		<li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b-2 px-3 py-2.5 last:border-b-0">
			<span className="min-w-0 flex-1">
				<span className="block font-bold">{token.name}</span>
				<span className="text-ink-soft block text-[11px] tabular-nums">
					{token.prefix}… · made {formatDate(token.createdAt)} · last used{" "}
					{formatDate(token.lastUsedAt)}
				</span>
			</span>
			{confirming ? (
				<span className="flex gap-3">
					<button
						className="link !text-stamp text-[11px]"
						disabled={isPending}
						onClick={revoke}
						type="button"
					>
						Yes, revoke
					</button>
					<button className="link text-[11px]" onClick={cancel} type="button">
						Cancel
					</button>
				</span>
			) : (
				<button className="link text-[11px]" onClick={confirm} type="button">
					Revoke
				</button>
			)}
		</li>
	);
}

/** Settings → Agents: make and revoke the tokens agents log with. */
export function AgentTokens({ tokens }: { tokens: Token[] }) {
	const [created, setCreated] = useState<string | null>(null);
	const [status, setStatus] = useState<Status>(null);
	const { mutate: create, isPending } = useMutation(createApiTokenMutation);

	const onSubmit = useCallback(
		(e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const form = e.currentTarget;
			const name = String(new FormData(form).get("name")).trim();
			if (!name) {
				return;
			}
			create(name, {
				onSuccess: ({ token }) => {
					form.reset();
					setCreated(token);
					setStatus(null);
				},
				onError: (error) =>
					setStatus({ ok: false, text: error.message || "Could not make it." }),
			});
		},
		[create]
	);

	return (
		<div className="grid gap-6">
			{tokens.length > 0 && (
				<ul className="m-0 grid list-none border-2 p-0">
					{tokens.map((t) => (
						<TokenRow key={t.id} token={t} />
					))}
				</ul>
			)}

			<form className="grid gap-5" method="post" onSubmit={onSubmit}>
				<label className="field">
					Token name
					<input
						maxLength={60}
						name="name"
						placeholder="e.g. Claude Code on my laptop"
						required
					/>
				</label>
				<div className="flex items-center gap-5">
					<button className="btn-primary" disabled={isPending} type="submit">
						Make a token
					</button>
					{status !== null && (
						<span className="text-destructive text-xs" role="alert">
							{status.text}
						</span>
					)}
				</div>
			</form>

			{created !== null && <SetupSteps token={created} />}
		</div>
	);
}
