import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { AgentTokens } from "#/components/agent-tokens";
import { NumberField } from "#/components/number-field";
import { authClient, useAfterSignOut } from "#/lib/auth-client";
import type { GridKey } from "#/lib/impact";
import { DEFAULT_GRID, formatEnergy, GRIDS } from "#/lib/impact";
import {
	apiTokensQuery,
	deleteMyUsageMutation,
	saveSettingsMutation,
} from "#/lib/queries";
import { exportMyData } from "#/server/usage";
import { useSettings } from "../_authed";

export const Route = createFileRoute("/_authed/settings")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(apiTokensQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "Settings · EcoQuery" }] }),
	component: Settings,
});

type Status = { ok: boolean; text: string } | null;

/** How far the budget's − and + buttons move it */
const BUDGET_STEP_WH = 10;

function StatusLine({ status }: { status: Status }) {
	if (!status) {
		return null;
	}
	return (
		<span
			className={`text-xs ${status.ok ? "font-bold" : "text-destructive"}`}
			role={status.ok ? "status" : "alert"}
		>
			{status.text}
		</span>
	);
}

function Section({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: React.ReactNode;
}) {
	return (
		<section className="grid gap-x-10 gap-y-5 border-t-2 py-9 lg:grid-cols-[18rem_1fr]">
			<div>
				<h2 className="display m-0 text-3xl">{title}</h2>
				<p className="text-ink-soft mt-2 text-xs">{description}</p>
			</div>
			<div className="max-w-xl min-w-0">{children}</div>
		</section>
	);
}

function download(name: string, type: string, content: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	a.click();
	URL.revokeObjectURL(url);
}

const CSV_SPECIAL = /[",\n]/u;

const csvCell = (v: unknown) => {
	const s = v === null || v === undefined ? "" : String(v);
	return CSV_SPECIAL.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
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

			<Section
				description="These change how your numbers are worked out. Energy and water stay the same; only carbon depends on the grid."
				title="Estimates"
			>
				<EstimateForm
					budget={settings.monthlyBudgetWh}
					grid={settings.grid as GridKey}
				/>
			</Section>

			<Section
				description="Let AI agents log their own usage. Make a token, paste the prompt you get into your agent, and it sets itself up: Claude Code logs every reply through a hook, and other agents log through the EcoQuery MCP server or the HTTP API. A token only logs usage and reads totals. It can't see or change your account."
				title="Agents"
			>
				<AgentTokens tokens={tokens} />
			</Section>

			<Section description="The name shown in the header." title="Profile">
				<ProfileForm name={user.name} onSaved={reloadSession} />
			</Section>

			<Section
				description="Changing it signs you out everywhere else."
				title="Password"
			>
				<PasswordForm />
			</Section>

			<Section
				description="Download everything stored about your usage, or clear it and start again."
				title="Your data"
			>
				<DataActions />
			</Section>

			<Section
				description="Removes your account and all usage data for good. This cannot be undone."
				title="Delete account"
			>
				<DeleteAccount onDeleted={leave} />
			</Section>
		</div>
	);
}

function EstimateForm({
	grid: savedGrid,
	budget,
}: {
	grid: GridKey;
	budget: number | null;
}) {
	const [grid, setGrid] = useState<GridKey>(
		savedGrid in GRIDS ? savedGrid : DEFAULT_GRID
	);
	const [budgetText, setBudgetText] = useState(budget ? String(budget) : "");
	const [status, setStatus] = useState<Status>(null);
	const { mutate: save, isPending } = useMutation(saveSettingsMutation);

	const onGrid = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
		setGrid(e.currentTarget.value as GridKey);
	}, []);

	const onSubmit = useCallback(
		(e: React.FormEvent) => {
			e.preventDefault();
			const value = budgetText.trim() === "" ? null : Number(budgetText);
			if (value !== null && !(value > 0)) {
				setStatus({ ok: false, text: "Budget must be a positive number." });
				return;
			}
			save(
				{ grid, monthlyBudgetWh: value },
				{
					onSuccess: () => setStatus({ ok: true, text: "Saved ✓" }),
					onError: () =>
						setStatus({ ok: false, text: "Could not save. Try again." }),
				}
			);
		},
		[budgetText, grid, save]
	);

	return (
		<form className="grid gap-6" method="post" onSubmit={onSubmit}>
			<fieldset className="m-0 min-w-0 border-0 p-0">
				<legend className="mb-2 p-0 text-[10.5px] tracking-[0.14em] uppercase">
					Carbon assumption
				</legend>
				<div className="grid border-2">
					{(Object.keys(GRIDS) as GridKey[]).map((key) => (
						<label
							className="bg-card hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-stamp flex cursor-pointer items-center gap-3 border-b-2 px-3 py-2.5 last:border-b-0 has-[:focus-visible]:outline-3"
							key={key}
						>
							<input
								checked={grid === key}
								className="sr-only"
								name="grid"
								onChange={onGrid}
								type="radio"
								value={key}
							/>
							<span className="min-w-0 flex-1">
								<span className="block font-bold">{GRIDS[key].label}</span>
								<span className="block text-[11px] opacity-75">
									{GRIDS[key].note}
								</span>
							</span>
							<span className="shrink-0 text-[11px] tabular-nums">
								{GRIDS[key].gPerKwh} g/kWh
							</span>
						</label>
					))}
				</div>
				<p className="text-ink-soft mt-2 text-[11px]">
					What counts is the grid feeding the data centre, not where you live,
					and providers rarely say. Pick the case you want to plan for.
				</p>
			</fieldset>

			<NumberField
				description={
					Number(budgetText) > 0
						? `${formatEnergy(Number(budgetText))} a month is about ${Math.round(Number(budgetText) / 0.3 / 30).toLocaleString()} standard chat prompts a day.`
						: "Leave empty for no budget."
				}
				label="Monthly energy budget, in Wh (optional)"
				min={1}
				onChange={setBudgetText}
				placeholder="e.g. 200"
				step={BUDGET_STEP_WH}
				value={budgetText}
			/>

			<div className="flex items-center gap-5">
				<button className="btn-primary" disabled={isPending} type="submit">
					Save estimates
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function ProfileForm({ name, onSaved }: { name: string; onSaved: () => void }) {
	const [status, setStatus] = useState<Status>(null);

	const onSubmit = useCallback(
		async (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const next = String(new FormData(e.currentTarget).get("name")).trim();
			if (!next) {
				return;
			}
			const { error } = await authClient.updateUser({ name: next });
			setStatus(
				error
					? { ok: false, text: error.message ?? "Could not save." }
					: { ok: true, text: "Saved ✓" }
			);
			if (!error) {
				onSaved();
			}
		},
		[onSaved]
	);

	return (
		<form className="grid gap-5" method="post" onSubmit={onSubmit}>
			<label className="field">
				Name
				<input defaultValue={name} maxLength={80} name="name" required />
			</label>
			<div className="flex items-center gap-5">
				<button className="btn-primary" type="submit">
					Save name
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function PasswordForm() {
	const [status, setStatus] = useState<Status>(null);

	const onSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = e.currentTarget;
		const data = new FormData(form);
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
	}, []);

	return (
		<form className="grid gap-5" method="post" onSubmit={onSubmit}>
			<label className="field">
				Current password
				<input
					autoComplete="current-password"
					name="current"
					required
					type="password"
				/>
			</label>
			<label className="field">
				New password
				<input
					autoComplete="new-password"
					minLength={8}
					name="next"
					required
					type="password"
				/>
			</label>
			<div className="flex items-center gap-5">
				<button className="btn-primary" type="submit">
					Change password
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function DataActions() {
	const [confirming, setConfirming] = useState(false);
	const [status, setStatus] = useState<Status>(null);
	const { mutate: deleteUsage, isPending: deleting } = useMutation(
		deleteMyUsageMutation
	);

	const exportAs = useCallback(async (format: "json" | "csv") => {
		try {
			const data = await exportMyData();
			if (format === "json") {
				download(
					"ecoquery-data.json",
					"application/json",
					JSON.stringify(data, null, 2)
				);
			} else {
				const header = [
					"date",
					"source",
					"tool",
					"kind",
					"model",
					"count",
					"energy_wh",
					"note",
				];
				const rows = data.entries.map((e) =>
					[
						e.date,
						e.source,
						e.tool,
						e.kind,
						e.model,
						e.count,
						e.energyWh,
						e.note,
					]
						.map(csvCell)
						.join(",")
				);
				download(
					"ecoquery-usage.csv",
					"text/csv",
					[header.join(","), ...rows].join("\n")
				);
			}
		} catch {
			setStatus({ ok: false, text: "Could not export. Try again." });
		}
	}, []);
	const exportJson = useCallback(() => exportAs("json"), [exportAs]);
	const exportCsv = useCallback(() => exportAs("csv"), [exportAs]);

	const clearAll = useCallback(() => {
		deleteUsage(undefined, {
			onSuccess: () => setStatus({ ok: true, text: "All usage data deleted." }),
			onError: () =>
				setStatus({ ok: false, text: "Could not delete. Try again." }),
			onSettled: () => setConfirming(false),
		});
	}, [deleteUsage]);
	const cancelClear = useCallback(() => setConfirming(false), []);
	const askClear = useCallback(() => {
		setStatus(null);
		setConfirming(true);
	}, []);

	return (
		<div className="grid gap-5">
			<div className="flex flex-wrap gap-3">
				<button className="btn-secondary" onClick={exportJson} type="button">
					Download JSON
				</button>
				<button className="btn-secondary" onClick={exportCsv} type="button">
					Download CSV
				</button>
			</div>
			<div className="flex flex-wrap items-center gap-3">
				{confirming ? (
					<>
						<span className="text-xs font-bold">
							Delete every entry and import?
						</span>
						<button
							className="btn-secondary !border-stamp !text-stamp hover:!bg-stamp hover:!text-paper"
							disabled={deleting}
							onClick={clearAll}
							type="button"
						>
							Yes, delete it all
						</button>
						<button
							className="btn-secondary"
							onClick={cancelClear}
							type="button"
						>
							Cancel
						</button>
					</>
				) : (
					<button className="btn-secondary" onClick={askClear} type="button">
						Clear all usage data
					</button>
				)}
				<StatusLine status={status} />
			</div>
		</div>
	);
}

function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
	const [status, setStatus] = useState<Status>(null);

	const onSubmit = useCallback(
		async (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const password = String(new FormData(e.currentTarget).get("password"));
			const { error } = await authClient.deleteUser({ password });
			if (error) {
				setStatus({
					ok: false,
					text: error.message ?? "Could not delete the account.",
				});
				return;
			}
			onDeleted();
		},
		[onDeleted]
	);

	return (
		<form className="grid gap-5" method="post" onSubmit={onSubmit}>
			<label className="field">
				Confirm with your password
				<input
					autoComplete="current-password"
					name="password"
					required
					type="password"
				/>
			</label>
			<div className="flex items-center gap-5">
				<button
					className="btn-secondary !border-stamp !text-stamp hover:!bg-stamp hover:!text-paper"
					type="submit"
				>
					Delete my account
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}
