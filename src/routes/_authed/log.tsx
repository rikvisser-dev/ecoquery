import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { KindPicker } from "#/components/kind-picker";
import { Receipt } from "#/components/receipt";
import {
	comparison,
	estimateEnergyWh,
	INTERACTION_TYPES,
	type InteractionKind,
} from "#/lib/impact";
import { addManualEntry } from "#/server/usage";
import { useGridIntensity } from "../_authed";

export const Route = createFileRoute("/_authed/log")({
	head: () => ({ meta: [{ title: "Log usage · EcoQuery" }] }),
	component: LogUsage,
});

const TOOLS = [
	"ChatGPT",
	"Claude",
	"Gemini",
	"Copilot",
	"Perplexity",
	"Midjourney",
	"Other",
];

function today() {
	const d = new Date();
	d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
	return d.toISOString().slice(0, 10);
}

function LogUsage() {
	const router = useRouter();
	const gPerKwh = useGridIntensity();
	const [kind, setKind] = useState<InteractionKind>("text-standard");
	const [count, setCount] = useState(10);
	const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>(
		"idle",
	);
	const type = INTERACTION_TYPES[kind];
	const energyWh = estimateEnergyWh(kind, count || 0);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		setStatus("saving");
		try {
			await addManualEntry({
				data: {
					date: String(form.get("date")),
					tool: String(form.get("tool")),
					kind,
					count,
					note: String(form.get("note") ?? ""),
				},
			});
			setStatus("saved");
			await router.invalidate();
		} catch (err) {
			setStatus(err instanceof Error ? err.message : "Could not save");
		}
	}

	return (
		<div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
			<div>
				<h1 className="display mt-3 text-5xl sm:text-6xl">Log usage</h1>
				<p className="mt-4 text-ink-soft">
					Add a day's (or week's) usage. Rough counts are fine.
				</p>
				<form onSubmit={onSubmit} className="mt-8 grid gap-6">
					<div className="grid gap-4 sm:grid-cols-2">
						<label className="field">
							Date
							<input name="date" type="date" defaultValue={today()} required />
						</label>
						<label className="field">
							Tool
							<select name="tool" defaultValue="ChatGPT">
								{TOOLS.map((t) => (
									<option key={t}>{t}</option>
								))}
							</select>
						</label>
					</div>
					<KindPicker
						name="kind"
						legend="What kind of use?"
						value={kind}
						onChange={(k) => {
							setKind(k);
							setStatus("idle");
						}}
					/>
					<div className="grid gap-4 sm:grid-cols-2">
						<label className="field">
							How many {type.unit}s?
							<input
								type="number"
								min={1}
								max={100000}
								value={count}
								onChange={(e) => {
									setCount(Number(e.target.value));
									setStatus("idle");
								}}
								required
							/>
						</label>
						<label className="field">
							Note (optional)
							<input
								name="note"
								maxLength={200}
								placeholder="e.g. refactoring session"
							/>
						</label>
					</div>
					<div className="flex items-center gap-4">
						<button
							type="submit"
							className="btn-primary"
							disabled={status === "saving"}
						>
							{status === "saving" ? "Saving…" : "Save entry"}
						</button>
						{status === "saved" && (
							<span className="text-xs font-bold text-ink">Saved ✓</span>
						)}
						{!["idle", "saving", "saved"].includes(status) && (
							<span role="alert" className="text-xs text-destructive">
								{status}
							</span>
						)}
					</div>
				</form>
			</div>
			<div className="lg:pt-28">
				<Receipt
					className="mx-auto lg:sticky lg:top-24"
					item={`${(count || 0).toLocaleString()} × ${type.label.toLowerCase()}`}
					shared
					energyWh={energyWh}
					gPerKwh={gPerKwh}
					footnote={comparison(energyWh, gPerKwh)}
				/>
			</div>
		</div>
	);
}
