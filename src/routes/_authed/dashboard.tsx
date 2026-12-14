import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { BarList, ColumnChart, StatStrip } from "#/components/charts";
import { CountUp } from "#/components/count-up";
import {
	DEFAULT_GRID,
	EQUIVALENTS,
	energyRangeWh,
	formatEnergy,
	formatKg,
	formatKgCo2,
	formatWater,
	GRIDS,
	type GridKey,
	INTERACTION_TYPES,
	type InteractionKind,
	impactFromEnergy,
} from "#/lib/impact";
import { fillMonths, monthLabel, previousMonth } from "#/lib/months";
import { deleteEntry, getDashboard } from "#/server/usage";
import { useGridIntensity, useSettings } from "../_authed";

export const Route = createFileRoute("/_authed/dashboard")({
	// The month is fixed here so server and browser agree on "this month".
	loader: async () => ({
		...(await getDashboard()),
		month: new Date().toISOString().slice(0, 7),
	}),
	head: () => ({ meta: [{ title: "My footprint · EcoQuery" }] }),
	component: Dashboard,
});

function kindLabel(kind: string) {
	return INTERACTION_TYPES[kind as InteractionKind]?.label ?? kind;
}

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
			{children && <span className="text-xs">{children}</span>}
		</div>
	);
}

function Dashboard() {
	const data = Route.useLoaderData();
	const { user } = Route.useRouteContext();
	const settings = useSettings();
	const gPerKwh = useGridIntensity();
	const router = useRouter();

	if (data.totals.count === 0) {
		return (
			<div className="mx-auto max-w-2xl py-12 text-center">
				<div className="kicker">Hi {user.name}</div>
				<h1 className="display mt-4 text-5xl sm:text-6xl">
					Nothing logged yet
				</h1>
				<p className="mx-auto mt-5 max-w-lg text-ink-soft">
					Import a ChatGPT or Claude data export to backfill your history, or
					log usage by hand.
				</p>
				<div className="mt-8 flex justify-center gap-4">
					<Link to="/import" className="btn-primary">
						Import chats
					</Link>
					<Link to="/log" className="btn-secondary">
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
			if (!(k.kind in INTERACTION_TYPES)) return acc;
			const r = energyRangeWh(k.kind, k.count);
			return { lowWh: acc.lowWh + r.lowWh, highWh: acc.highWh + r.highWh };
		},
		{ lowWh: 0, highWh: 0 },
	);
	const kinds = [...data.byKind].sort((a, b) => b.energyWh - a.energyWh);
	const top = kinds[0];
	const topShare = Math.round((top.energyWh / data.totals.energyWh) * 100);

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
				<Link to="/log" className="btn-primary mr-2 mb-2">
					Log usage
				</Link>
			</header>

			<StatStrip
				items={[
					{
						label: "Carbon footprint · kg CO₂e",
						value: <CountUp value={total.co2g} format={formatKg} />,
						hint: `Published range ${formatKg(co2(span.lowWh))} to ${formatKg(co2(span.highWh))} · ≈ ${rounded(total.co2g * EQUIVALENTS.carKmPerGCo2)} km by petrol car · ${GRIDS[settings.grid as GridKey]?.label ?? GRIDS[DEFAULT_GRID].label}`,
					},
					{
						label: "Energy",
						value: <CountUp value={total.energyWh} format={formatEnergy} />,
						hint: `≈ ${rounded(total.energyWh * EQUIVALENTS.phoneChargesPerWh)} phone charges`,
					},
					{
						label: "Water",
						value: <CountUp value={total.waterMl} format={formatWater} />,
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
						<CountUp value={co2(thisMonth)} format={formatKg} />
					</div>
					<p className="mt-3 text-xs text-ink-soft">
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
							<Link to="/settings" className="link">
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
					<p className="mt-2 text-xs text-ink-soft">
						{leverTip(top.kind)}{" "}
						<Link to="/reduce" className="link text-ink">
							More ways to cut it
						</Link>
					</p>
				</section>
			</div>

			<section className="panel p-6">
				<PanelHeading title="Carbon per month">kg CO₂e, estimated</PanelHeading>
				<ColumnChart
					title="Estimated carbon footprint per month"
					formatTick={(g) => `${Number((g / 1000).toPrecision(2))} kg`}
					data={fillMonths(data.byMonth, data.month).map((m) => ({
						label: monthLabel(m.month),
						value: co2(m.energyWh),
						display: `${formatKgCo2(co2(m.energyWh))} · ${formatEnergy(m.energyWh)} · ${m.count.toLocaleString()} interactions`,
					}))}
				/>
			</section>

			<div className="grid gap-8 lg:grid-cols-2">
				<section className="panel p-6">
					<PanelHeading title="By interaction type" />
					<BarList
						title="Carbon footprint by interaction type"
						data={kinds.map((k) => ({
							label: kindLabel(k.kind),
							value: co2(k.energyWh),
							display: formatKgCo2(co2(k.energyWh)),
						}))}
					/>
				</section>
				<section className="panel p-6">
					<PanelHeading title="By tool" />
					<BarList
						title="Carbon footprint by tool"
						data={data.byTool.map((t) => ({
							label: t.tool,
							value: co2(t.energyWh),
							display: formatKgCo2(co2(t.energyWh)),
						}))}
					/>
				</section>
			</div>

			{data.recent.length > 0 && (
				<section className="panel p-6">
					<PanelHeading title="Recent manual entries">
						<Link to="/history" search={{ page: 1 }} className="link">
							All entries →
						</Link>
					</PanelHeading>
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left text-xs">
							<tbody>
								{data.recent.slice(0, 5).map((e) => (
									<tr key={e.id} className="border-t">
										<td className="py-2.5 pr-4 whitespace-nowrap tabular-nums">
											{e.date}
										</td>
										<td className="py-2.5 pr-4 font-bold">{e.tool}</td>
										<td className="py-2.5 pr-4 text-ink-soft">
											{e.count} × {kindLabel(e.kind).toLowerCase()}
											{e.note && <span> · {e.note}</span>}
										</td>
										<td className="py-2.5 pr-2 text-right whitespace-nowrap tabular-nums">
											{formatEnergy(e.energyWh)}
										</td>
										<td className="w-8 py-2.5 text-right">
											<button
												type="button"
												aria-label="Delete entry"
												className="cursor-pointer p-1 hover:text-destructive"
												onClick={async () => {
													await deleteEntry({ data: { id: e.id } });
													await router.invalidate();
												}}
											>
												<Trash2 className="size-4" />
											</button>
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
