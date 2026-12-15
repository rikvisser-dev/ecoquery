import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { Basis } from "#/components/basis";
import { InsightList } from "#/components/insight-list";
import { Receipt } from "#/components/receipt";
import type { SelectOption } from "#/components/select";
import { Select } from "#/components/select";
import { Slider } from "#/components/slider";
import { record } from "#/data";
import { SOURCE_TYPES } from "#/data/schema";
import type { InteractionKind } from "#/lib/impact";
import {
	comparison,
	formatEnergy,
	formatKgCo2,
	INTERACTION_TYPES,
	impactFromEnergy,
} from "#/lib/impact";
import type { ModelRow, UsageSummary, WhatIf } from "#/lib/insights";
import {
	buildInsights,
	potentialSavingWh,
	standardPromptsPerDay,
	typicalMonthWh,
	usageSummary,
	whatIfSavingWh,
} from "#/lib/insights";
import { modelInfo, modelLabel } from "#/lib/models";
import { dashboardQuery, saveRoleMutation } from "#/lib/queries";
import type { Role, RoleInUse } from "#/lib/role";
import {
	isRole,
	mixParts,
	ROLE_KEYS,
	ROLES,
	roleInUse,
	usageMix,
} from "#/lib/role";

import { useGridIntensity, useSettings } from "../_authed";

const kindLabel = (kind: string) =>
	INTERACTION_TYPES[kind as InteractionKind]?.label ?? kind;

/** "0.42 Wh", or "19–29 Wh" when the source gives only a range. */
const figure = (
	low: number | null,
	value: number | null,
	high: number | null
) => {
	if (value !== null) {
		return value.toLocaleString();
	}
	return `${low?.toLocaleString() ?? "?"}–${high?.toLocaleString() ?? "?"}`;
};

/** The published figure for a model, where the dataset has one. */
const PublishedFigure = ({ model }: { model: string | null }) => {
	const basis = model ? modelInfo(model)?.basis : undefined;
	if (!basis) {
		return <span className="text-ink-soft">None published</span>;
	}
	const d = record(basis);
	return (
		<span>
			<strong className="tabular-nums">
				{figure(d.low, d.value, d.high)} {d.unit}
			</strong>{" "}
			<span className="text-ink-soft">
				{d.subject}. {d.source.publisher}
				{d.source.type === "vendor" &&
					` (${SOURCE_TYPES.vendor.toLowerCase()})`}
				.
			</span>
		</span>
	);
};

/** One row per model, merging the kinds a model was logged under. */
const groupByModel = (rows: ModelRow[]) => {
	const map = new Map<string, ModelRow & { kinds: Set<string> }>();
	for (const r of rows) {
		const key = r.model ?? "";
		const acc = map.get(key) ?? {
			...r,
			count: 0,
			energyWh: 0,
			kinds: new Set<string>(),
		};
		acc.count += r.count;
		acc.energyWh += r.energyWh;
		acc.kinds.add(r.kind);
		map.set(key, acc);
	}
	const groups = [...map.values()];
	groups.sort((a, b) => b.energyWh - a.energyWh);
	return groups;
};

const SLIDERS: { key: keyof WhatIf; label: string }[] = [
	{
		key: "reasoningToStandard",
		label: "Reasoning prompts moved to a standard model",
	},
	{ key: "standardToSmall", label: 'Standard prompts moved to a "mini" model' },
	{ key: "fewerMedia", label: "Fewer images and video clips" },
];

const PERCENT = 100;

const WhatIfPanel = ({
	summary,
	gPerKwh,
}: {
	summary: UsageSummary;
	gPerKwh: number;
}) => {
	const [whatIf, setWhatIf] = useState<WhatIf>({
		reasoningToStandard: 0.5,
		standardToSmall: 0.25,
		fewerMedia: 0.25,
	});
	const onSlide = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
		const key = e.currentTarget.name as keyof WhatIf;
		const value = Number(e.currentTarget.value) / PERCENT;
		setWhatIf((current) => ({ ...current, [key]: value }));
	}, []);
	const savedWh = whatIfSavingWh(summary, whatIf);
	const typical = typicalMonthWh(summary);
	const share = typical > 0 ? Math.round((savedWh / typical) * PERCENT) : 0;

	return (
		<div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
			<div className="grid content-start gap-7">
				{SLIDERS.map((s) => (
					<label className="field" key={s.key}>
						<span className="flex items-end justify-between gap-4">
							{s.label}
							<span className="numeral text-4xl tracking-normal">
								{Math.round(whatIf[s.key] * PERCENT)}%
							</span>
						</span>
						<Slider
							max={PERCENT}
							min={0}
							name={s.key}
							onChange={onSlide}
							step={5}
							value={Math.round(whatIf[s.key] * PERCENT)}
						/>
					</label>
				))}
				<p className="text-ink-soft m-0 text-xs">
					Worked out on your average month, {formatEnergy(typical)}. Moving a
					prompt to a lighter model saves the answering energy; the training
					share it carries stays.
				</p>
			</div>
			<Receipt
				className="mx-auto"
				energyWh={savedWh}
				footnote={`${share}% of a typical month. ${comparison(savedWh, gPerKwh)}`}
				gPerKwh={gPerKwh}
				item="Saved in an average month"
			/>
		</div>
	);
};

const pct = (share: number) => `${Math.round(share * PERCENT)}%`;

/** The picker's choice for leaving the role to the usage. */
const FROM_USAGE = "from-usage";

type RoleChoice = Role | typeof FROM_USAGE;

const ROLE_OPTIONS: SelectOption<RoleChoice>[] = [
	{ value: FROM_USAGE, label: "Work it out from my usage" },
	...ROLE_KEYS.map((key) => ({
		value: key,
		label: ROLES[key].label,
		hint: ROLES[key].description,
	})),
];

/** Under the picker: where the role in use came from. */
const roleNote = ({ guess, role }: RoleInUse): string => {
	if (guess) {
		return `Now ${ROLES[role].label.toLowerCase()}: ${pct(guess.share)} of your energy goes on ${guess.what}. Choose another if that isn't you.`;
	}
	return "Your choice. It changes the steps under each tip; what a tip saves still comes from your usage.";
};

/** Who the tips are worded for: the user's choice, or what their usage says. */
const RolePicker = ({
	chosen,
	inUse,
}: {
	/** The saved choice, or null while it is left to the usage */
	chosen: Role | null;
	inUse: RoleInUse;
}) => {
	const {
		mutate: save,
		isError,
		isPending,
		variables,
	} = useMutation(saveRoleMutation);
	const onChange = useCallback(
		(choice: RoleChoice) => save(choice === FROM_USAGE ? null : choice),
		[save]
	);
	// The new choice shows at once; the tips follow when it is saved
	const shown = isPending ? (variables ?? null) : chosen;

	return (
		<Select
			description={
				isError ? (
					<span className="text-destructive" role="alert">
						Could not save. Try again.
					</span>
				) : (
					roleNote(inUse)
				)
			}
			label="Tips written for"
			onChange={onChange}
			options={ROLE_OPTIONS}
			value={shown ?? FROM_USAGE}
		/>
	);
};

/** How much someone uses, on what, and who their tips are worded for. */
const UsageProfile = ({
	chosen,
	inUse,
	summary,
}: {
	chosen: Role | null;
	inUse: RoleInUse;
	summary: UsageSummary;
}) => {
	const parts = mixParts(usageMix(summary.byModel));
	const perDay = standardPromptsPerDay(summary);
	return (
		<section
			aria-label="Your use"
			className="panel divide-ink grid divide-y-2 lg:grid-cols-2 lg:divide-x-2 lg:divide-y-0"
		>
			<div className="p-5 sm:p-6">
				<h2 className="kicker m-0">A typical month</h2>
				<div className="numeral mt-4 text-5xl sm:mt-5">
					{formatEnergy(typicalMonthWh(summary))}
				</div>
				<p className="text-ink-soft mt-3 mb-0 text-xs">
					The energy of about{" "}
					{perDay < 10
						? perDay.toFixed(1)
						: Math.round(perDay).toLocaleString()}{" "}
					standard chat prompts a day.
				</p>
				<ul className="m-0 mt-4 grid list-none gap-1 p-0 text-xs">
					{parts.map((part) => (
						<li className="flex gap-3" key={part.what}>
							<span className="w-9 shrink-0 text-right font-bold tabular-nums">
								{pct(part.share)}
							</span>
							{part.what}
						</li>
					))}
				</ul>
			</div>
			<div className="p-5 sm:p-6">
				<RolePicker chosen={chosen} inUse={inUse} />
			</div>
		</section>
	);
};

const renderBasis = (ids: readonly string[]) => <Basis ids={ids} />;

const Insights = () => {
	const { user } = Route.useRouteContext();
	const { data } = useSuspenseQuery(dashboardQuery(user.id));
	const settings = useSettings();
	const gPerKwh = useGridIntensity();

	if (data.totals.count === 0) {
		return (
			<div className="mx-auto max-w-2xl py-12 text-center">
				<h1 className="display text-5xl sm:text-6xl">No insights yet</h1>
				<p className="text-ink-soft mx-auto mt-5 max-w-lg">
					Insights are worked out from your own usage. Connect an agent,{" "}
					<Link className="link" hash="your-data" to="/settings">
						import a ChatGPT or Claude export
					</Link>{" "}
					with the ecoquery CLI, or log a few days by hand, and they appear
					here.
				</p>
				<div className="mt-8 flex justify-center gap-4">
					<Link className="btn-primary" hash="agents" to="/settings">
						Connect an agent
					</Link>
					<Link className="btn-secondary" to="/log">
						Log usage
					</Link>
				</div>
			</div>
		);
	}

	const summary = usageSummary(data, settings);
	const chosen = settings.role && isRole(settings.role) ? settings.role : null;
	const inUse = roleInUse(chosen, usageMix(summary.byModel));
	const insights = buildInsights(summary);
	const potential = potentialSavingWh(insights);
	const models = groupByModel(data.byModel);
	const knownModels = models.filter((m) => m.model).length;
	const co2 = (wh: number) => formatKgCo2(impactFromEnergy(wh, gPerKwh).co2g);

	return (
		<div className="space-y-14">
			<header className="max-w-3xl">
				<div className="kicker">
					{data.totals.count.toLocaleString()} interactions ·{" "}
					{knownModels === 1 ? "1 model" : `${knownModels} models`}
				</div>
				<h1 className="display mt-3 text-5xl sm:text-6xl">Your insights</h1>
				<p className="text-ink-soft mt-4 max-w-[38rem]">
					Worked out from your own usage with the same estimates as your totals.
					{potential > 0 &&
						` Following every tip below would save about ${formatEnergy(potential)} and ${co2(potential)} a month.`}
				</p>
			</header>

			<UsageProfile chosen={chosen} inUse={inUse} summary={summary} />

			<section>
				<h2 className="kicker mb-4">
					Tips for you, written for {ROLES[inUse.role].label.toLowerCase()}
				</h2>
				<InsightList
					gPerKwh={gPerKwh}
					insights={insights}
					renderBasis={renderBasis}
				/>
			</section>

			<section>
				<h2 className="kicker mb-4">By model</h2>
				<div className="panel overflow-x-auto">
					<table className="w-full border-collapse text-left text-xs">
						<thead>
							<tr className="text-ink-soft">
								<th className="p-3 font-normal">Model</th>
								<th className="p-3 font-normal">Counted as</th>
								<th className="p-3 text-right font-normal">Requests</th>
								<th className="p-3 text-right font-normal">Energy</th>
								<th className="p-3 text-right font-normal">Carbon</th>
								<th className="min-w-[16rem] p-3 font-normal">
									Published figure for this model
								</th>
							</tr>
						</thead>
						<tbody>
							{models.map((m) => (
								<tr className="border-t align-top" key={m.model ?? ""}>
									<td className="p-3">
										<span className="block font-bold">
											{m.model ? modelLabel(m.model) : "Model not recorded"}
										</span>
										<span className="text-ink-soft">{m.tool}</span>
									</td>
									<td className="p-3">
										{[...m.kinds].map(kindLabel).join(", ")}
									</td>
									<td className="p-3 text-right tabular-nums">
										{m.count.toLocaleString()}
									</td>
									<td className="p-3 text-right whitespace-nowrap tabular-nums">
										{formatEnergy(m.energyWh)}
									</td>
									<td className="p-3 text-right whitespace-nowrap tabular-nums">
										{co2(m.energyWh)}
									</td>
									<td className="p-3">
										<PublishedFigure model={m.model} />
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<p className="text-ink-soft mt-3 max-w-[44rem] text-xs">
					Estimates follow the kind each model is counted as, because few
					providers publish per-model figures and those that exist were measured
					differently. Where one exists it is shown for comparison.{" "}
					<Link className="link" to="/methodology">
						How the kinds are estimated
					</Link>
				</p>
			</section>

			<section>
				<h2 className="kicker mb-4">What if</h2>
				<WhatIfPanel gPerKwh={gPerKwh} summary={summary} />
			</section>
		</div>
	);
};

export const Route = createFileRoute("/_authed/insights")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(dashboardQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "Insights · EcoQuery" }] }),
	component: Insights,
});
