import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck, Trash2, Upload } from "lucide-react";
import { useCallback, useState } from "react";

import { Receipt } from "#/components/receipt";
import type { ParsedExport } from "#/lib/chat-export";
import { parseExportFile } from "#/lib/chat-export";
import { estimateEnergyWh } from "#/lib/impact";
import {
	deleteImportMutation,
	importsQuery,
	saveImportMutation,
} from "#/lib/queries";
import { useGridIntensity } from "../_authed";

export const Route = createFileRoute("/_authed/import")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(importsQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "Import chats · EcoQuery" }] }),
	component: ImportPage,
});

const PROVIDER_LABEL = { chatgpt: "ChatGPT", claude: "Claude" } as const;

function DeleteImportButton({ id, label }: { id: string; label: string }) {
	const { mutate, isPending } = useMutation(deleteImportMutation);
	const remove = useCallback(() => mutate(id), [id, mutate]);

	return (
		<button
			aria-label={`Delete ${label} import`}
			className="text-ink-soft hover:text-destructive ml-auto cursor-pointer rounded p-1 disabled:opacity-50"
			disabled={isPending}
			onClick={remove}
			type="button"
		>
			<Trash2 className="size-4" />
		</button>
	);
}

function ImportPage() {
	const { user } = Route.useRouteContext();
	const { data: imports } = useSuspenseQuery(importsQuery(user.id));
	const { mutate: save, isPending: saving } = useMutation(saveImportMutation);
	const gPerKwh = useGridIntensity();
	const [parsed, setParsed] = useState<
		(ParsedExport & { fileName: string }) | null
	>(null);
	const [error, setError] = useState<string | null>(null);
	const [reading, setReading] = useState(false);
	const busy = reading || saving;

	const onFile = useCallback(async (file: File | undefined) => {
		if (!file) {
			return;
		}
		setError(null);
		setParsed(null);
		setReading(true);
		try {
			const result = await parseExportFile(file);
			if (result.days.length === 0) {
				throw new Error("No AI responses found in this export.");
			}
			setParsed({ ...result, fileName: file.name });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not read file");
		} finally {
			setReading(false);
		}
	}, []);

	const onPick = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			void onFile(e.target.files?.[0]);
			e.target.value = "";
		},
		[onFile]
	);

	const onCancel = useCallback(() => setParsed(null), []);

	const onConfirm = useCallback(() => {
		if (!parsed) {
			return;
		}
		save(
			{
				provider: parsed.provider,
				fileName: parsed.fileName,
				conversations: parsed.conversations,
				days: parsed.days,
			},
			{
				onSuccess: () => setParsed(null),
				onError: (err) => setError(err.message || "Could not save import"),
			}
		);
	}, [parsed, save]);

	const summary = parsed && {
		responses: parsed.days
			.filter((d) => d.kind !== "image")
			.reduce((n, d) => n + d.count, 0),
		images: parsed.days
			.filter((d) => d.kind === "image")
			.reduce((n, d) => n + d.count, 0),
		energyWh: parsed.days.reduce(
			(n, d) => n + estimateEnergyWh(d.kind, d.count),
			0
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
					<p className="text-ink-soft mt-4">
						Upload the data export from ChatGPT (Settings → Data controls →
						Export data) or Claude (Settings → Privacy → Export data). The zip
						or its <code>conversations.json</code> both work.
					</p>
				</div>

				<label className="bg-card hover:bg-shade has-[:focus-visible]:outline-stamp flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed p-12 text-center transition-colors has-[:focus-visible]:outline-3">
					<Upload aria-hidden className="text-ink size-7" />
					<span className="mt-1 text-[15px] font-bold">
						{busy ? "Reading…" : "Choose an export file"}
					</span>
					<span className="text-ink-soft font-mono text-xs">.zip or .json</span>
					<input
						accept=".zip,.json,application/zip,application/json"
						className="sr-only"
						disabled={busy}
						onChange={onPick}
						type="file"
					/>
				</label>

				<div className="bg-shade flex items-start gap-3 px-4 py-3 text-xs">
					<ShieldCheck
						aria-hidden
						className="text-ink mt-0.5 size-5 shrink-0"
					/>
					<p className="m-0">
						Your file is read in this browser tab. Only counts of AI responses
						get sent to the server. Message text never leaves your device.
					</p>
				</div>

				{Boolean(error) && (
					<p className="text-destructive m-0 text-xs" role="alert">
						{error}
					</p>
				)}

				{imports.length > 0 && (
					<section>
						<h2 className="kicker mb-1">Previous imports</h2>
						<ul className="m-0 list-none border-b p-0 text-xs">
							{imports.map((i) => (
								<li
									className="flex items-center gap-4 border-t py-3"
									key={i.id}
								>
									<span className="font-bold">
										{PROVIDER_LABEL[i.provider]}
									</span>
									<span className="text-ink-soft">
										{i.responses.toLocaleString()} interactions · {i.firstDate}{" "}
										to {i.lastDate}
									</span>
									<DeleteImportButton
										id={i.id}
										label={PROVIDER_LABEL[i.provider]}
									/>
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
							energyWh={summary.energyWh}
							footnote={`${parsed.conversations.toLocaleString()} conversations, ${summary.range}.`}
							gPerKwh={gPerKwh}
							item={`${PROVIDER_LABEL[parsed.provider]} export: ${summary.responses.toLocaleString()} responses${summary.images > 0 ? `, ${summary.images.toLocaleString()} images` : ""}`}
							shared
						/>
						{imports.some((i) => i.provider === parsed.provider) && (
							<p className="text-ink-soft mt-5 text-xs">
								This replaces your previous {PROVIDER_LABEL[parsed.provider]}{" "}
								import. Exports are cumulative, so nothing gets counted twice.
							</p>
						)}
						<div className="mt-5 flex gap-3">
							<button
								className="btn-primary"
								disabled={busy}
								onClick={onConfirm}
								type="button"
							>
								Save import
							</button>
							<button
								className="btn-secondary"
								onClick={onCancel}
								type="button"
							>
								Cancel
							</button>
						</div>
					</div>
				) : (
					<div className="text-ink-soft mx-auto hidden max-w-sm border-2 border-dashed p-8 text-center text-xs lg:block">
						Your receipt appears here once you choose a file. Nothing is saved
						until you confirm.
					</div>
				)}
			</div>
		</div>
	);
}
