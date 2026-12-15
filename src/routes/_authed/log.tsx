import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { KindPicker } from "#/components/kind-picker";
import { Receipt } from "#/components/receipt";
import type { InteractionKind } from "#/lib/impact";
import { comparison, estimateEnergyWh, INTERACTION_TYPES } from "#/lib/impact";
import { modelInfo, modelsForTool } from "#/lib/models";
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
	const [tool, setTool] = useState("ChatGPT");
	const [model, setModel] = useState("");
	const [kind, setKind] = useState<InteractionKind>("text-standard");
	const toolModels = modelsForTool(tool);
	const chosenModel = modelInfo(model);

	const onTool = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
		setTool(e.currentTarget.value);
		setModel("");
		setStatus("idle");
	}, []);

	// A model decides the kind; the kind picker stays free to override it
	const onModel = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
		const picked = modelInfo(e.currentTarget.value);
		setModel(e.currentTarget.value);
		if (picked) {
			setKind(picked.kind);
		}
		setStatus("idle");
	}, []);
	const [count, setCount] = useState(10);
	const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>(
		"idle"
	);
	const type = INTERACTION_TYPES[kind];
	const energyWh = estimateEnergyWh(kind, count || 0);

	const onKind = useCallback((k: InteractionKind) => {
		setKind(k);
		setStatus("idle");
	}, []);

	const onCount = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
		setCount(Number(e.target.value));
		setStatus("idle");
	}, []);

	const onSubmit = useCallback(
		async (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const form = new FormData(e.currentTarget);
			setStatus("saving");
			try {
				await addManualEntry({
					data: {
						date: String(form.get("date")),
						tool,
						model: model || null,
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
		},
		[tool, model, kind, count, router]
	);

	return (
		<div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
			<div>
				<h1 className="display mt-3 text-5xl sm:text-6xl">Log usage</h1>
				<p className="text-ink-soft mt-4">
					Add a day's (or week's) usage. Rough counts are fine.
				</p>
				<form className="mt-8 grid gap-6" method="post" onSubmit={onSubmit}>
					<div className="grid gap-4 sm:grid-cols-2">
						<label className="field">
							Date
							<input defaultValue={today()} name="date" required type="date" />
						</label>
						<label className="field">
							Tool
							<select name="tool" onChange={onTool} value={tool}>
								{TOOLS.map((t) => (
									<option key={t}>{t}</option>
								))}
							</select>
						</label>
					</div>
					{toolModels.length > 0 && (
						<label className="field">
							Model (optional)
							<select name="model" onChange={onModel} value={model}>
								<option value="">Not sure, or several</option>
								{toolModels.map((m) => (
									<option key={m.id} value={m.id}>
										{m.label} · {INTERACTION_TYPES[m.kind].label.toLowerCase()}
									</option>
								))}
							</select>
							<span className="text-ink-soft text-[11px] font-normal tracking-normal normal-case">
								{chosenModel
									? `Counted as ${INTERACTION_TYPES[chosenModel.kind].label.toLowerCase()}. Insights use it to suggest lighter options.`
									: "Picking one sets the kind below and gives you model-specific insights."}
							</span>
						</label>
					)}
					<KindPicker
						legend="What kind of use?"
						name="kind"
						onChange={onKind}
						value={kind}
					/>
					<div className="grid gap-4 sm:grid-cols-2">
						<label className="field">
							How many {type.unit}s?
							<input
								max={100_000}
								min={1}
								onChange={onCount}
								required
								type="number"
								value={count}
							/>
						</label>
						<label className="field">
							Note (optional)
							<input
								maxLength={200}
								name="note"
								placeholder="e.g. refactoring session"
							/>
						</label>
					</div>
					<div className="flex items-center gap-4">
						<button
							className="btn-primary"
							disabled={status === "saving"}
							type="submit"
						>
							{status === "saving" ? "Saving…" : "Save entry"}
						</button>
						{status === "saved" && (
							<span className="text-ink text-xs font-bold">Saved ✓</span>
						)}
						{!["idle", "saving", "saved"].includes(status) && (
							<span className="text-destructive text-xs" role="alert">
								{status}
							</span>
						)}
					</div>
				</form>
			</div>
			<div className="lg:pt-28">
				<Receipt
					className="mx-auto lg:sticky lg:top-24"
					energyWh={energyWh}
					footnote={comparison(energyWh, gPerKwh)}
					gPerKwh={gPerKwh}
					item={`${(count || 0).toLocaleString()} × ${type.label.toLowerCase()}`}
					shared
				/>
			</div>
		</div>
	);
}
