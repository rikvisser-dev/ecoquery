import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { DatePicker } from "#/components/date-picker";
import { KindPicker } from "#/components/kind-picker";
import { NumberField } from "#/components/number-field";
import { Receipt } from "#/components/receipt";
import { Select } from "#/components/select";
import { todayIso } from "#/lib/calendar";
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
].map((tool) => ({ label: tool, value: tool }));

const MAX_COUNT = 100_000;

function LogUsage() {
	const router = useRouter();
	const gPerKwh = useGridIntensity();
	const [date, setDate] = useState(todayIso);
	const [tool, setTool] = useState("ChatGPT");
	const [model, setModel] = useState("");
	const [kind, setKind] = useState<InteractionKind>("text-standard");
	const toolModels = modelsForTool(tool);
	const chosenModel = modelInfo(model);
	const modelOptions = [
		{ label: "Not sure, or several", value: "" },
		...toolModels.map((m) => ({
			hint: INTERACTION_TYPES[m.kind].label.toLowerCase(),
			label: m.label,
			value: m.id,
		})),
	];

	const onDate = useCallback((next: string) => {
		setDate(next);
		setStatus("idle");
	}, []);

	const onTool = useCallback((next: string) => {
		setTool(next);
		setModel("");
		setStatus("idle");
	}, []);

	// A model decides the kind; the kind picker stays free to override it
	const onModel = useCallback((next: string) => {
		const picked = modelInfo(next);
		setModel(next);
		if (picked) {
			setKind(picked.kind);
		}
		setStatus("idle");
	}, []);
	const [countText, setCountText] = useState("10");
	const count = Number(countText) || 0;
	const onCount = useCallback((next: string) => {
		setCountText(next);
		setStatus("idle");
	}, []);
	const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>(
		"idle"
	);
	const type = INTERACTION_TYPES[kind];
	const energyWh = estimateEnergyWh(kind, count);

	const onKind = useCallback((next: InteractionKind) => {
		setKind(next);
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
						date,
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
		[date, tool, model, kind, count, router]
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
						<DatePicker
							label="Date"
							max={todayIso()}
							name="date"
							onChange={onDate}
							value={date}
						/>
						<Select
							label="Tool"
							name="tool"
							onChange={onTool}
							options={TOOLS}
							value={tool}
						/>
					</div>
					{toolModels.length > 0 && (
						<Select
							description={
								chosenModel
									? `Counted as ${INTERACTION_TYPES[chosenModel.kind].label.toLowerCase()}. Insights use it to suggest lighter options.`
									: "Picking one sets the kind below and gives you model-specific insights."
							}
							label="Model (optional)"
							name="model"
							onChange={onModel}
							options={modelOptions}
							value={model}
						/>
					)}
					<KindPicker
						legend="What kind of use?"
						name="kind"
						onChange={onKind}
						value={kind}
					/>
					<div className="grid gap-4 sm:grid-cols-2">
						<NumberField
							integer
							label={`How many ${type.unit}s?`}
							max={MAX_COUNT}
							min={1}
							onChange={onCount}
							required
							value={countText}
						/>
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
					item={`${count.toLocaleString()} × ${type.label.toLowerCase()}`}
					shared
				/>
			</div>
		</div>
	);
}
