import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { authClient } from "#/lib/auth-client";
import { DEFAULT_GRID, formatEnergy, GRIDS, type GridKey } from "#/lib/impact";
import { deleteMyUsage, exportMyData, saveSettings } from "#/server/usage";
import { useSettings } from "../_authed";

export const Route = createFileRoute("/_authed/settings")({
	head: () => ({ meta: [{ title: "Settings · EcoQuery" }] }),
	component: Settings,
});

type Status = { ok: boolean; text: string } | null;

function StatusLine({ status }: { status: Status }) {
	if (!status) return null;
	return (
		<span
			role={status.ok ? "status" : "alert"}
			className={`text-xs ${status.ok ? "font-bold" : "text-destructive"}`}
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
				<p className="mt-2 text-xs text-ink-soft">{description}</p>
			</div>
			<div className="min-w-0 max-w-xl">{children}</div>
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

const csvCell = (v: unknown) => {
	const s = v == null ? "" : String(v);
	return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

function Settings() {
	const { user } = Route.useRouteContext();
	const settings = useSettings();
	const router = useRouter();

	return (
		<div>
			<div className="kicker">{user.email}</div>
			<h1 className="display mt-3 mb-10 text-5xl sm:text-6xl">Settings</h1>

			<Section
				title="Estimates"
				description="These change how your numbers are worked out. Energy and water stay the same; only carbon depends on the grid."
			>
				<EstimateForm
					grid={settings.grid as GridKey}
					budget={settings.monthlyBudgetWh}
					onSaved={() => router.invalidate()}
				/>
			</Section>

			<Section title="Profile" description="The name shown in the header.">
				<ProfileForm name={user.name} onSaved={() => router.invalidate()} />
			</Section>

			<Section
				title="Password"
				description="Changing it signs you out everywhere else."
			>
				<PasswordForm />
			</Section>

			<Section
				title="Your data"
				description="Download everything stored about your usage, or clear it and start again."
			>
				<DataActions onCleared={() => router.invalidate()} />
			</Section>

			<Section
				title="Delete account"
				description="Removes your account and all usage data for good. This cannot be undone."
			>
				<DeleteAccount
					onDeleted={async () => {
						await router.invalidate();
						await router.navigate({ to: "/" });
					}}
				/>
			</Section>
		</div>
	);
}

function EstimateForm({
	grid: savedGrid,
	budget,
	onSaved,
}: {
	grid: GridKey;
	budget: number | null;
	onSaved: () => void;
}) {
	const [grid, setGrid] = useState<GridKey>(
		savedGrid in GRIDS ? savedGrid : DEFAULT_GRID,
	);
	const [budgetText, setBudgetText] = useState(budget ? String(budget) : "");
	const [status, setStatus] = useState<Status>(null);

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		const value = budgetText.trim() === "" ? null : Number(budgetText);
		if (value !== null && !(value > 0)) {
			setStatus({ ok: false, text: "Budget must be a positive number." });
			return;
		}
		try {
			await saveSettings({ data: { grid, monthlyBudgetWh: value } });
			setStatus({ ok: true, text: "Saved ✓" });
			onSaved();
		} catch {
			setStatus({ ok: false, text: "Could not save. Try again." });
		}
	}

	return (
		<form onSubmit={onSubmit} className="grid gap-6">
			<fieldset className="m-0 min-w-0 border-0 p-0">
				<legend className="mb-2 p-0 text-[10.5px] tracking-[0.14em] uppercase">
					Carbon assumption
				</legend>
				<div className="grid border-2">
					{(Object.keys(GRIDS) as GridKey[]).map((key) => (
						<label
							key={key}
							className="flex cursor-pointer items-center gap-3 border-b-2 bg-card px-3 py-2.5 last:border-b-0 hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-stamp"
						>
							<input
								type="radio"
								name="grid"
								value={key}
								checked={grid === key}
								onChange={() => setGrid(key)}
								className="sr-only"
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
				<p className="mt-2 text-[11px] text-ink-soft">
					What counts is the grid feeding the data centre, not where you live,
					and providers rarely say. Pick the case you want to plan for.
				</p>
			</fieldset>

			<label className="field">
				Monthly energy budget, in Wh (optional)
				<input
					type="number"
					min={1}
					step="any"
					inputMode="decimal"
					placeholder="e.g. 200"
					value={budgetText}
					onChange={(e) => setBudgetText(e.target.value)}
				/>
				<span className="text-[11px] tracking-normal text-ink-soft normal-case">
					{Number(budgetText) > 0
						? `${formatEnergy(Number(budgetText))} a month is about ${Math.round(Number(budgetText) / 0.3 / 30).toLocaleString()} standard chat prompts a day.`
						: "Leave empty for no budget."}
				</span>
			</label>

			<div className="flex items-center gap-5">
				<button type="submit" className="btn-primary">
					Save estimates
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function ProfileForm({ name, onSaved }: { name: string; onSaved: () => void }) {
	const [status, setStatus] = useState<Status>(null);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const next = String(new FormData(e.currentTarget).get("name")).trim();
		if (!next) return;
		const { error } = await authClient.updateUser({ name: next });
		setStatus(
			error
				? { ok: false, text: error.message ?? "Could not save." }
				: { ok: true, text: "Saved ✓" },
		);
		if (!error) onSaved();
	}

	return (
		<form onSubmit={onSubmit} className="grid gap-5">
			<label className="field">
				Name
				<input name="name" defaultValue={name} required maxLength={80} />
			</label>
			<div className="flex items-center gap-5">
				<button type="submit" className="btn-primary">
					Save name
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function PasswordForm() {
	const [status, setStatus] = useState<Status>(null);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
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
	}

	return (
		<form onSubmit={onSubmit} className="grid gap-5">
			<label className="field">
				Current password
				<input
					name="current"
					type="password"
					required
					autoComplete="current-password"
				/>
			</label>
			<label className="field">
				New password
				<input
					name="next"
					type="password"
					required
					minLength={8}
					autoComplete="new-password"
				/>
			</label>
			<div className="flex items-center gap-5">
				<button type="submit" className="btn-primary">
					Change password
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}

function DataActions({ onCleared }: { onCleared: () => void }) {
	const [confirming, setConfirming] = useState(false);
	const [status, setStatus] = useState<Status>(null);

	async function exportAs(format: "json" | "csv") {
		try {
			const data = await exportMyData();
			if (format === "json") {
				download(
					"ecoquery-data.json",
					"application/json",
					JSON.stringify(data, null, 2),
				);
			} else {
				const header = [
					"date",
					"source",
					"tool",
					"kind",
					"count",
					"energy_wh",
					"note",
				];
				const rows = data.entries.map((e) =>
					[e.date, e.source, e.tool, e.kind, e.count, e.energyWh, e.note]
						.map(csvCell)
						.join(","),
				);
				download(
					"ecoquery-usage.csv",
					"text/csv",
					[header.join(","), ...rows].join("\n"),
				);
			}
		} catch {
			setStatus({ ok: false, text: "Could not export. Try again." });
		}
	}

	return (
		<div className="grid gap-5">
			<div className="flex flex-wrap gap-3">
				<button
					type="button"
					className="btn-secondary"
					onClick={() => exportAs("json")}
				>
					Download JSON
				</button>
				<button
					type="button"
					className="btn-secondary"
					onClick={() => exportAs("csv")}
				>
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
							type="button"
							className="btn-secondary !border-stamp !text-stamp hover:!bg-stamp hover:!text-paper"
							onClick={async () => {
								try {
									await deleteMyUsage();
									setStatus({ ok: true, text: "All usage data deleted." });
									onCleared();
								} catch {
									setStatus({
										ok: false,
										text: "Could not delete. Try again.",
									});
								}
								setConfirming(false);
							}}
						>
							Yes, delete it all
						</button>
						<button
							type="button"
							className="btn-secondary"
							onClick={() => setConfirming(false)}
						>
							Cancel
						</button>
					</>
				) : (
					<button
						type="button"
						className="btn-secondary"
						onClick={() => {
							setStatus(null);
							setConfirming(true);
						}}
					>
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

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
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
	}

	return (
		<form onSubmit={onSubmit} className="grid gap-5">
			<label className="field">
				Confirm with your password
				<input
					name="password"
					type="password"
					required
					autoComplete="current-password"
				/>
			</label>
			<div className="flex items-center gap-5">
				<button
					type="submit"
					className="btn-secondary !border-stamp !text-stamp hover:!bg-stamp hover:!text-paper"
				>
					Delete my account
				</button>
				<StatusLine status={status} />
			</div>
		</form>
	);
}
