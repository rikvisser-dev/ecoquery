import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useCallback } from "react";

import { BarList, ColumnChart, StatStrip } from "#/components/charts";
import { CountUp } from "#/components/count-up";
import { InsightList } from "#/components/insight-list";
import type { GridKey, InteractionKind } from "#/lib/impact";
import {
	DEFAULT_GRID,
	EQUIVALENTS,
	energyRangeWh,
	formatEnergy,
	formatKg,
	formatKgCo2,
	formatWater,
	GRIDS,
	INTERACTION_TYPES,
	impactFromEnergy,
} from "#/lib/impact";
import { buildInsights } from "#/lib/insights";
import { modelLabel } from "#/lib/models";
import { fillMonths, monthLabel, previousMonth } from "#/lib/months";
import { dashboardQuery, deleteEntryMutation } from "#/lib/queries";
import { useGridIntensity, useSettings } from "../_authed";

export const Route = createFileRoute("/_authed/dashboard")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(dashboardQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "My footprint · EcoQuery" }] }),
	component: Dashboard,
});

function kindLabel(kind: string) {
	return INTERACTION_TYPES[kind as InteractionKind]?.label ?? kind;
}

/** Insights shown on the overview; the rest are on /insights. */
const TOP_INSIGHTS = 2;

const rounded = (n: number) =>
	n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString();

/** What switching away from this kind of use would save. */
function leverTip(kind: string): string {
	const wh = (k: InteractionKind) => INTERACTION_TYPES[k].whPerUnit;
	const standard = wh("text-standard");
	switch (kind) {
		case "text-reasoning":
			return `Everyday questions rarely need a reasoning model. A standard prompt uses about ${Math.round(wh("text-reasoning") / standard)} times less.`;
		case "image":
			return `Each image costs about ${Math.round(wh("image") / standard)} standard prompts. Refine the wording before you regenerate.`;
		case "video":
			return `One clip costs about ${Math.round(wh("video") / standard)} standard prompts. Storyboard with stills first.`;
		case "text-standard":
			return `Quick questions can go to a small or "mini" model. Answering takes about ${Math.round(standard / wh("text-short"))} times less, though the training share stays the same.`;
		default:
			return "You are already on the lightest option.";
	}
}

function PanelHeading({
	title,
	children,
}: {
	title: string;
	children?: React.ReactNode;
}) {
	return (
		<div className="mb-6 flex items-baseline justify-between gap-4">
			<h2 className="m-0 text-[15px] font-bold">{title}</h2>
			{Boolean(children) && <span className="text-xs">{children}</span>}
		</div>
	);
}

const kgTick = (g: number) => `${Number((g / 1000).toPrecision(2))} kg`;

function DeleteEntryButton({ id }: { id: number }) {
	const { mutate, isPending } = useMutation(deleteEntryMutation);
	const remove = useCallback(() => mutate(id), [id, mutate]);

	return (
		<button
			aria-label="Delete entry"
			className="hover:text-destructive cursor-pointer p-1 disabled:opacity-50"
			disabled={isPending}
			onClick={remove}
			type="button"
		>
			<Trash2 className="size-4" />
		</button>
	);
}

function Dashboard() {
	const { user } = Route.useRouteContext();
	const { data } = useSuspenseQuery(dashboardQuery(user.id));
	const settings = useSettings();
	const gPerKwh = useGridIntensity();

	if (data.totals.count === 0) {
		return (
			<div className="mx-auto max-w-2xl py-12 text-center">
				<div className="kicker">Hi {user.name}</div>
				<h1 className="display mt-4 text-5xl sm:text-6xl">
					Nothing logged yet
				</h1>
				<p className="text-ink-soft mx-auto mt-5 max-w-lg">
					Connect your AI agents so they log their own use, or log usage by
					hand. To add your ChatGPT or Claude history,{" "}
					<Link className="link" hash="your-data" to="/settings">
						import its data export
					</Link>{" "}
					with the ecoquery CLI.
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

	const total = impactFromEnergy(data.totals.energyWh, gPerKwh);
	/** Grams of CO₂e for an amount of energy, on the chosen grid. */
	const co2 = (energyWh: number) => impactFromEnergy(energyWh, gPerKwh).co2g;
	const months = new Map(data.byMonth.map((m) => [m.month, m]));
	const thisMonth = months.get(data.month)?.energyWh ?? 0;
	const lastMonth = months.get(previousMonth(data.month))?.energyWh ?? 0;
	const change = lastMonth > 0 ? (thisMonth - lastMonth) / lastMonth : null;
	const budget = settings.monthlyBudgetWh;
	// The same usage at the lowest and highest published figures
	const span = data.byKind.reduce(
		(acc, k) => {
			if (!(k.kind in INTERACTION_TYPES)) {
				return acc;
			}
			const r = energyRangeWh(k.kind, k.count);
			return { lowWh: acc.lowWh + r.lowWh, highWh: acc.highWh + r.highWh };
		},
		{ lowWh: 0, highWh: 0 }
	);
	const kinds = [...data.byKind].sort((a, b) => b.energyWh - a.energyWh);
	const [top] = kinds;
	const topShare = Math.round((top.energyWh / data.totals.energyWh) * 100);
	const insights = buildInsights({
		budgetWh: budget,
		byKind: data.byKind,
		byModel: data.byModel,
		byMonth: data.byMonth,
		day: data.day,
		month: data.month,
	}).slice(0, TOP_INSIGHTS);

	return (
		<div className="space-y-8">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<div className="kicker">
						{data.totals.count.toLocaleString()} interactions tracked
					</div>
					<h1 className="display mt-3 text-5xl sm:text-6xl">
						Your carbon footprint
					</h1>
				</div>
				<Link className="btn-primary mr-2 mb-2" to="/log">
					Log usage
				</Link>
			</header>

			<StatStrip
				items={[
					{
						label: "Carbon footprint · kg CO₂e",
						value: <CountUp format={formatKg} value={total.co2g} />,
						hint: `Published range ${formatKg(co2(span.lowWh))} to ${formatKg(co2(span.highWh))} · ≈ ${rounded(total.co2g * EQUIVALENTS.carKmPerGCo2)} km by petrol car · ${GRIDS[settings.grid as GridKey]?.label ?? GRIDS[DEFAULT_GRID].label}`,
					},
					{
						label: "Energy",
						value: <CountUp format={formatEnergy} value={total.energyWh} />,
						hint: `≈ ${rounded(total.energyWh * EQUIVALENTS.phoneChargesPerWh)} phone charges`,
					},
					{
						label: "Water",
						value: <CountUp format={formatWater} value={total.waterMl} />,
						hint: `${formatWater(total.waterOnsiteMl)} for cooling on site, the rest for generating the electricity`,
					},
				]}
			/>

			<div className="grid gap-8 lg:grid-cols-2">
				<section className="panel p-6">
					<PanelHeading title={`This month · ${monthLabel(data.month)}`}>
						{change === null
							? "No data for last month"
							: `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change * 100))}% vs last month`}
					</PanelHeading>
					<div className="numeral text-6xl">
						<CountUp format={formatKg} value={co2(thisMonth)} />
					</div>
					<p className="text-ink-soft mt-3 text-xs">
						CO₂e, from {formatEnergy(thisMonth)} of electricity
					</p>
					{budget ? (
						<div className="mt-6">
							<div className="dither-25 h-3.5">
								<div
									className={`h-full ${thisMonth > budget ? "bg-stamp" : "bg-ink"}`}
									style={{
										width: `${Math.min(100, (thisMonth / budget) * 100)}%`,
									}}
								/>
							</div>
							<p className="mt-2 text-xs">
								{thisMonth > budget ? (
									<strong className="text-stamp">
										Over your {formatEnergy(budget)} energy budget by{" "}
										{formatEnergy(thisMonth - budget)}
									</strong>
								) : (
									<>
										{Math.round((thisMonth / budget) * 100)}% of your{" "}
										{formatEnergy(budget)} monthly energy budget
									</>
								)}
							</p>
						</div>
					) : (
						<p className="mt-6 text-xs">
							<Link className="link" to="/settings">
								Set a monthly budget
							</Link>{" "}
							to track yourself against it.
						</p>
					)}
				</section>

				<section className="panel p-6">
					<PanelHeading title="Where most of it comes from" />
					<div className="numeral text-6xl">{topShare}%</div>
					<p className="mt-4">
						of your footprint comes from{" "}
						<strong>{kindLabel(top.kind).toLowerCase()}</strong>.
					</p>
					<p className="text-ink-soft mt-2 text-xs">
						{leverTip(top.kind)}{" "}
						<Link className="link text-ink" to="/reduce">
							More ways to cut it
						</Link>
					</p>
				</section>
			</div>

			{insights.length > 0 && (
				<section className="panel p-6">
					<PanelHeading title="Your top tips">
						<Link className="link" to="/insights">
							All insights →
						</Link>
					</PanelHeading>
					<InsightList gPerKwh={gPerKwh} insights={insights} />
				</section>
			)}

			<section className="panel p-6">
				<PanelHeading title="Carbon per month">kg CO₂e, estimated</PanelHeading>
				<ColumnChart
					data={fillMonths(data.byMonth, data.month).map((m) => ({
						label: monthLabel(m.month),
						value: co2(m.energyWh),
						display: `${formatKgCo2(co2(m.energyWh))} · ${formatEnergy(m.energyWh)} · ${m.count.toLocaleString()} interactions`,
					}))}
					formatTick={kgTick}
					title="Estimated carbon footprint per month"
				/>
			</section>

			<div className="grid gap-8 lg:grid-cols-2">
				<section className="panel p-6">
					<PanelHeading title="By interaction type" />
					<BarList
						data={kinds.map((k) => ({
							label: kindLabel(k.kind),
							value: co2(k.energyWh),
							display: formatKgCo2(co2(k.energyWh)),
						}))}
						title="Carbon footprint by interaction type"
					/>
				</section>
				<section className="panel p-6">
					<PanelHeading title="By tool" />
					<BarList
						data={data.byTool.map((t) => ({
							label: t.tool,
							value: co2(t.energyWh),
							display: formatKgCo2(co2(t.energyWh)),
						}))}
						title="Carbon footprint by tool"
					/>
				</section>
			</div>

			{data.recent.length > 0 && (
				<section className="panel p-6">
					<PanelHeading title="Recently logged">
						<Link className="link" search={{ page: 1 }} to="/history">
							All entries →
						</Link>
					</PanelHeading>
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left text-xs">
							<tbody>
								{data.recent.slice(0, 5).map((e) => (
									<tr className="border-t" key={e.id}>
										<td className="py-2.5 pr-4 whitespace-nowrap tabular-nums">
											{e.date}
										</td>
										<td className="py-2.5 pr-4 font-bold">
											{e.model ? modelLabel(e.model) : e.tool}
										</td>
										<td className="text-ink-soft py-2.5 pr-4">
											{e.count} × {kindLabel(e.kind).toLowerCase()}
											{Boolean(e.note) && <span> · {e.note}</span>}
										</td>
										<td className="py-2.5 pr-2 text-right whitespace-nowrap tabular-nums">
											{formatEnergy(e.energyWh)}
										</td>
										<td className="w-8 py-2.5 text-right">
											<DeleteEntryButton id={e.id} />
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			)}
		</div>
	);
}
