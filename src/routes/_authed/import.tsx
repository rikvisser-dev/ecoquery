import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ShieldCheck, Trash2, Upload } from "lucide-react";
import { useState } from "react";

import { Receipt } from "#/components/receipt";
import { type ParsedExport, parseExportFile } from "#/lib/chat-export";
import { estimateEnergyWh } from "#/lib/impact";
import { deleteImport, getImports, saveImport } from "#/server/usage";
import { useGridIntensity } from "../_authed";

export const Route = createFileRoute("/_authed/import")({
	loader: () => getImports(),
	head: () => ({ meta: [{ title: "Import chats · EcoQuery" }] }),
	component: ImportPage,
});

const PROVIDER_LABEL = { chatgpt: "ChatGPT", claude: "Claude" } as const;

function ImportPage() {
	const imports = Route.useLoaderData();
	const router = useRouter();
	const gPerKwh = useGridIntensity();
	const [parsed, setParsed] = useState<
		(ParsedExport & { fileName: string }) | null
	>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	async function onFile(file: File | undefined) {
		if (!file) return;
		setError(null);
		setParsed(null);
		setBusy(true);
		try {
			const result = await parseExportFile(file);
			if (result.days.length === 0)
				throw new Error("No AI responses found in this export.");
			setParsed({ ...result, fileName: file.name });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not read file");
		} finally {
			setBusy(false);
		}
	}

	async function onConfirm() {
		if (!parsed) return;
		setBusy(true);
		try {
			await saveImport({
				data: {
					provider: parsed.provider,
					fileName: parsed.fileName,
					conversations: parsed.conversations,
					days: parsed.days,
				},
			});
			setParsed(null);
			await router.invalidate();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save import");
		} finally {
			setBusy(false);
		}
	}

	const summary = parsed && {
		responses: parsed.days
			.filter((d) => d.kind !== "image")
			.reduce((n, d) => n + d.count, 0),
		images: parsed.days
			.filter((d) => d.kind === "image")
			.reduce((n, d) => n + d.count, 0),
		energyWh: parsed.days.reduce(
			(n, d) => n + estimateEnergyWh(d.kind, d.count),
			0,
		),
		range: (() => {
			const dates = parsed.days.map((d) => d.date).sort();
			return `${dates[0]} to ${dates.at(-1)}`;
		})(),
	};

	return (
		<div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
			<div className="space-y-7">
				<div>
					<h1 className="display mt-3 text-5xl sm:text-6xl">
						Import your chats
					</h1>
					<p className="mt-4 text-ink-soft">
						Upload the data export from ChatGPT (Settings → Data controls →
						Export data) or Claude (Settings → Privacy → Export data). The zip
						or its <code>conversations.json</code> both work.
					</p>
				</div>

				<label className="flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed bg-card p-12 text-center transition-colors hover:bg-shade has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-stamp">
					<Upload className="size-7 text-ink" aria-hidden />
					<span className="mt-1 text-[15px] font-bold">
						{busy ? "Reading…" : "Choose an export file"}
					</span>
					<span className="font-mono text-xs text-ink-soft">.zip or .json</span>
					<input
						type="file"
						accept=".zip,.json,application/zip,application/json"
						className="sr-only"
						disabled={busy}
						onChange={(e) => {
							void onFile(e.target.files?.[0]);
							e.target.value = "";
						}}
					/>
				</label>

				<div className="flex items-start gap-3 bg-shade px-4 py-3 text-xs ">
					<ShieldCheck
						className="mt-0.5 size-5 shrink-0 text-ink"
						aria-hidden
					/>
					<p className="m-0">
						Your file is read in this browser tab. Only counts of AI responses
						get sent to the server. Message text never leaves your device.
					</p>
				</div>

				{error && (
					<p role="alert" className="m-0 text-xs text-destructive">
						{error}
					</p>
				)}

				{imports.length > 0 && (
					<section>
						<h2 className="kicker mb-1">Previous imports</h2>
						<ul className="m-0 list-none border-b p-0 text-xs">
							{imports.map((i) => (
								<li
									key={i.id}
									className="flex items-center gap-4 border-t py-3"
								>
									<span className="font-bold">
										{PROVIDER_LABEL[i.provider]}
									</span>
									<span className="text-ink-soft">
										{i.responses.toLocaleString()} interactions · {i.firstDate}{" "}
										to {i.lastDate}
									</span>
									<button
										type="button"
										aria-label={`Delete ${PROVIDER_LABEL[i.provider]} import`}
										className="ml-auto cursor-pointer rounded p-1 text-ink-soft hover:text-destructive"
										onClick={async () => {
											await deleteImport({ data: { id: i.id } });
											await router.invalidate();
										}}
									>
										<Trash2 className="size-4" />
									</button>
								</li>
							))}
						</ul>
					</section>
				)}
			</div>

			<div className="lg:pt-28">
				{parsed && summary ? (
					<div className="mx-auto w-[300px] max-w-full lg:sticky lg:top-24">
						<Receipt
							item={`${PROVIDER_LABEL[parsed.provider]} export: ${summary.responses.toLocaleString()} responses${summary.images > 0 ? `, ${summary.images.toLocaleString()} images` : ""}`}
							shared
							energyWh={summary.energyWh}
							gPerKwh={gPerKwh}
							footnote={`${parsed.conversations.toLocaleString()} conversations, ${summary.range}.`}
						/>
						{imports.some((i) => i.provider === parsed.provider) && (
							<p className="mt-5 text-xs text-ink-soft">
								This replaces your previous {PROVIDER_LABEL[parsed.provider]}{" "}
								import. Exports are cumulative, so nothing gets counted twice.
							</p>
						)}
						<div className="mt-5 flex gap-3">
							<button
								type="button"
								className="btn-primary"
								disabled={busy}
								onClick={onConfirm}
							>
								Save import
							</button>
							<button
								type="button"
								className="btn-secondary"
								onClick={() => setParsed(null)}
							>
								Cancel
							</button>
						</div>
					</div>
				) : (
					<div className="mx-auto hidden max-w-sm border-2 border-dashed p-8 text-center text-xs text-ink-soft lg:block">
						Your receipt appears here once you choose a file. Nothing is saved
						until you confirm.
					</div>
				)}
			</div>
		</div>
	);
}
