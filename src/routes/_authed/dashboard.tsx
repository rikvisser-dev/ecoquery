import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useCallback } from "react";

import { BarList, ColumnChart, StatStrip } from "#/components/charts";
import { CountUp } from "#/components/count-up";
import { InsightList } from "#/components/insight-list";
import { Receipt } from "#/components/receipt";
import { NO_CAPTURE } from "#/lib/analytics";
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
import { buildInsights, usageSummary } from "#/lib/insights";
import { modelLabel } from "#/lib/models";
import {
	daysInMonth,
	fillMonths,
	monthName,
	monthTick,
	previousMonth,
} from "#/lib/months";
import { dashboardQuery, deleteEntryMutation } from "#/lib/queries";

import { useGridIntensity, useSettings } from "../_authed";

const kindLabel = (kind: string) =>
	INTERACTION_TYPES[kind as InteractionKind]?.label ?? kind;

/** Insights shown on the overview; the rest are on /insights. */
const TOP_INSIGHTS = 2;

/** Entries shown under "Recently logged"; the rest are in History. */
const RECENT_ENTRIES = 5;

/** Within this share of either end of the budget bar, "Today" sits inside it. */
const TODAY_LABEL_EDGE = 0.12;

const rounded = (n: number) =>
	n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString();

/** What switching away from this kind of use would save. */
const wh = (k: InteractionKind) => INTERACTION_TYPES[k].whPerUnit;

const leverTip = (kind: string): string => {
	const standard = wh("text-standard");
	switch (kind) {
		case "text-reasoning": {
			return `Everyday questions rarely need a reasoning model. A standard prompt uses about ${Math.round(wh("text-reasoning") / standard)} times less.`;
		}
		case "image": {
			return `Each image costs about ${Math.round(wh("image") / standard)} standard prompts. Refine the wording before you regenerate.`;
		}
		case "video": {
			return `One clip costs about ${Math.round(wh("video") / standard)} standard prompts. Storyboard with stills first.`;
		}
		case "text-standard": {
			return `Quick questions can go to a small or "mini" model. Answering takes about ${Math.round(standard / wh("text-short"))} times less, though the training share stays the same.`;
		}
		default: {
			return "You are already on the lightest option.";
		}
	}
};

/** A section's label, with an optional link or note on the right. */
const SectionHeading = ({
	id,
	title,
	children,
}: {
	id?: string;
	title: string;
	children?: React.ReactNode;
}) => (
	<div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
		<h2 className="kicker m-0" id={id}>
			{title}
		</h2>
		{Boolean(children) && <span className="text-xs">{children}</span>}
	</div>
);

const kgTick = (g: number) => `${Number((g / 1000).toPrecision(2))} kg`;

const DeleteEntryButton = ({
	id,
	date,
	what,
}: {
	id: number;
	date: string;
	what: string;
}) => {
	const { mutate, isPending } = useMutation(deleteEntryMutation);
	const remove = useCallback(() => mutate(id), [id, mutate]);

	return (
		<button
			aria-label={`Delete ${what} from ${date}`}
			className="hover:text-destructive -mr-1 cursor-pointer p-1 disabled:opacity-50"
			disabled={isPending}
			onClick={remove}
			type="button"
		>
			<Trash2 className="size-4" />
		</button>
	);
};

/** Where "Today" sits over the budget bar: centred, or inside it near an end. */
const todayLabelShift = (share: number): string => {
	if (share < TODAY_LABEL_EDGE) {
		return "0";
	}
	return share > 1 - TODAY_LABEL_EDGE ? "-100%" : "-50%";
};

/**
 * This month's energy against the budget, with a mark for how much of the
 * month has gone: a fill that stays left of the mark is on pace to stay
 * within budget.
 */
const BudgetMeter = ({
	usedWh,
	budgetWh,
	day,
	days,
}: {
	usedWh: number;
	budgetWh: number;
	day: number;
	days: number;
}) => {
	const used = usedWh / budgetWh;
	const gone = Math.min(1, Math.max(0, day / days));
	const over = usedWh > budgetWh;
	return (
		<div className="mt-7">
			<div className="relative pt-5">
				<span
					aria-hidden
					className="caption absolute top-0"
					style={{
						left: `${gone * 100}%`,
						transform: `translateX(${todayLabelShift(gone)})`,
					}}
				>
					Today
				</span>
				<div className="dither-25 h-3.5">
					<div
						className={`h-full ${over ? "bg-stamp" : "bg-ink"}`}
						style={{ width: `${Math.min(100, used * 100)}%` }}
					/>
				</div>
				<span
					aria-hidden
					className="budget-today"
					style={{ left: `${gone * 100}%` }}
				/>
			</div>
			<p className="mt-2 mb-0 text-xs">
				{over ? (
					<strong className="text-stamp">
						Over your {formatEnergy(budgetWh)} energy budget by{" "}
						{formatEnergy(usedWh - budgetWh)}
					</strong>
				) : (
					<>
						{Math.round(used * 100)}% of your {formatEnergy(budgetWh)} monthly
						energy budget
					</>
				)}
			</p>
			<p className="text-ink-soft mt-1 mb-0 text-xs">
				Day {day} of {days}
				{over
					? ""
					: ` · on pace to ${used > gone ? "go over" : "stay within"} budget`}
			</p>
		</div>
	);
};

interface RecentEntry {
	count: number;
	date: string;
	energyWh: number;
	id: number;
	kind: string;
	model: string | null;
	note: string | null;
	source: string;
	tool: string;
}

/** The latest entries, as a ruled list that fits a phone. */
const RecentList = ({ entries }: { entries: RecentEntry[] }) => (
	<ul className="m-0 list-none border-b-2 p-0">
		{entries.map((e) => {
			const name = e.model ? modelLabel(e.model) : e.tool;
			return (
				<li
					className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-t-2 py-3"
					key={e.id}
				>
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-x-2.5">
							<span className="font-bold">{name}</span>
							{e.source === "agent" && (
								<span className="caption border px-1.5 py-px">Agent</span>
							)}
						</div>
						<div className="data text-ink-soft">
							<time dateTime={e.date}>{e.date}</time> ·{" "}
							{e.count.toLocaleString()} × {kindLabel(e.kind).toLowerCase()}
							{Boolean(e.note) && (
								<span className={NO_CAPTURE}> · {e.note}</span>
							)}
						</div>
					</div>
					<span className="data whitespace-nowrap tabular-nums">
						{formatEnergy(e.energyWh)}
					</span>
					<DeleteEntryButton date={e.date} id={e.id} what={name} />
				</li>
			);
		})}
	</ul>
);

/** Ways to start counting, for an account with nothing logged yet. */
const EmptyDashboard = ({ name }: { name: string }) => (
	<div className="grid items-start gap-14 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
		<div>
			<div className={`kicker ${NO_CAPTURE}`}>Hi {name}</div>
			<h1 className="display mt-4 text-5xl sm:text-6xl">Nothing logged yet</h1>
			<p className="text-ink-soft mt-5 max-w-lg">
				Your footprint fills in as you count your AI use. There are three ways
				to do that, and you can mix them.
			</p>
			<ol className="m-0 mt-9 list-none border-b-2 p-0">
				<li className="start-step">
					<span aria-hidden className="numeral text-4xl">
						1
					</span>
					<div>
						<h2 className="m-0 text-[15px] font-bold">
							Let your agents log their own use
						</h2>
						<p className="text-ink-soft mt-1 mb-0 text-sm">
							Make a token and paste the setup prompt into your agent, then
							watch it connect. Claude Code then logs every reply on its own.
						</p>
					</div>
					<Link className="btn-primary mr-2" to="/welcome">
						Connect an agent
					</Link>
				</li>
				<li className="start-step">
					<span aria-hidden className="numeral text-4xl">
						2
					</span>
					<div>
						<h2 className="m-0 text-[15px] font-bold">
							Import your chat history
						</h2>
						<p className="text-ink-soft mt-1 mb-0 text-sm">
							Backfill months of use from a ChatGPT or Claude data export with
							the ecoquery CLI. Only the counts are kept.
						</p>
					</div>
					<Link
						className="btn-secondary"
						search={{ step: "history" }}
						to="/welcome"
					>
						How to import
					</Link>
				</li>
				<li className="start-step">
					<span aria-hidden className="numeral text-4xl">
						3
					</span>
					<div>
						<h2 className="m-0 text-[15px] font-bold">Log usage by hand</h2>
						<p className="text-ink-soft mt-1 mb-0 text-sm">
							Add a day&apos;s or a week&apos;s use. Rough counts are fine.
						</p>
					</div>
					<Link className="btn-secondary" to="/log">
						Log usage
					</Link>
				</li>
			</ol>
		</div>
		<Receipt
			className="mx-auto"
			energyWh={0}
			footnote="Your totals print here once you log your first use."
			item="Your AI use, counted"
		/>
	</div>
);

const Dashboard = () => {
	const { user } = Route.useRouteContext();
	const { data } = useSuspenseQuery(dashboardQuery(user.id));
	const settings = useSettings();
	const gPerKwh = useGridIntensity();

	if (data.totals.count === 0) {
		return <EmptyDashboard name={user.name} />;
	}

	const total = impactFromEnergy(data.totals.energyWh, gPerKwh);
	/** Grams of CO₂e for an amount of energy, on the chosen grid. */
	const co2 = (energyWh: number) => impactFromEnergy(energyWh, gPerKwh).co2g;
	const months = new Map(data.byMonth.map((m) => [m.month, m]));
	const thisMonth = months.get(data.month)?.energyWh ?? 0;
	const lastMonth = months.get(previousMonth(data.month))?.energyWh ?? 0;
	const change = lastMonth > 0 ? (thisMonth - lastMonth) / lastMonth : null;
	const budget = settings.monthlyBudgetWh;
	const gridLabel =
		GRIDS[settings.grid as GridKey]?.label ?? GRIDS[DEFAULT_GRID].label;
	// The same usage at the lowest and highest published figures
	const span = { lowWh: 0, highWh: 0 };
	for (const k of data.byKind) {
		if (k.kind in INTERACTION_TYPES) {
			const r = energyRangeWh(k.kind, k.count);
			span.lowWh += r.lowWh;
			span.highWh += r.highWh;
		}
	}
	const kinds = [...data.byKind];
	kinds.sort((a, b) => b.energyWh - a.energyWh);
	const [top] = kinds;
	const topShare = Math.round((top.energyWh / data.totals.energyWh) * 100);
	const insights = buildInsights(usageSummary(data, settings)).slice(
		0,
		TOP_INSIGHTS
	);
	const recent = data.recent.slice(0, RECENT_ENTRIES);
	const firstMonth = data.byMonth[0]?.month ?? data.month;

	return (
		<div className="space-y-6 sm:space-y-8">
			<header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pb-2">
				<div>
					<div className="kicker">
						{data.totals.count.toLocaleString()} interactions since{" "}
						{monthName(firstMonth)}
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
						icon: "cloud",
						label: "Carbon · kg CO₂e",
						value: <CountUp format={formatKg} value={total.co2g} />,
						hint: (
							<>
								≈ {rounded(total.co2g * EQUIVALENTS.carKmPerGCo2)} km by petrol
								car. Published range {formatKg(co2(span.lowWh))} to{" "}
								{formatKg(co2(span.highWh))} ·{" "}
								<Link className="link" to="/settings">
									{gridLabel}
								</Link>
							</>
						),
					},
					{
						icon: "bolt",
						label: "Energy",
						value: <CountUp format={formatEnergy} value={total.energyWh} />,
						hint: `≈ ${rounded(total.energyWh * EQUIVALENTS.phoneChargesPerWh)} phone charges`,
					},
					{
						icon: "drop",
						label: "Water",
						value: <CountUp format={formatWater} value={total.waterMl} />,
						hint: `${formatWater(total.waterOnsiteMl)} for cooling on site, the rest for generating the electricity`,
					},
				]}
			/>

			<section
				aria-labelledby="this-month"
				className="panel grid lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]"
			>
				<div className="p-5 sm:p-6 lg:border-r-2">
					<SectionHeading id="this-month" title="This month">
						{change === null
							? "No data for last month"
							: `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change * 100))}% vs last month`}
					</SectionHeading>
					<p className="m-0 font-bold">{monthName(data.month)}</p>
					<div className="numeral mt-5 text-6xl">
						<CountUp format={formatKg} value={co2(thisMonth)} />
					</div>
					<p className="text-ink-soft mt-3 mb-0 text-xs">
						CO₂e, from {formatEnergy(thisMonth)} of electricity
					</p>
					{budget ? (
						<BudgetMeter
							budgetWh={budget}
							day={data.day}
							days={daysInMonth(data.month)}
							usedWh={thisMonth}
						/>
					) : (
						<p className="mt-7 mb-0 text-xs">
							<Link className="link" to="/settings">
								Set a monthly budget
							</Link>{" "}
							to track yourself against it.
						</p>
					)}
				</div>
				<div className="border-t-2 p-5 sm:p-6 lg:border-t-0">
					<SectionHeading title="Carbon per month">
						kg CO₂e, estimated
					</SectionHeading>
					<ColumnChart
						data={fillMonths(data.byMonth, data.month).map((m) => ({
							label: monthName(m.month),
							tick: monthTick(m.month),
							partial: m.month === data.month,
							value: co2(m.energyWh),
							display: `${formatKgCo2(co2(m.energyWh))} · ${formatEnergy(m.energyWh)} · ${m.count.toLocaleString()} interactions`,
						}))}
						formatTick={kgTick}
						height={210}
						partialLabel="This month so far"
						reference={
							budget ? { label: "Budget", value: co2(budget) } : undefined
						}
						title="Estimated carbon footprint per month"
					/>
				</div>
			</section>

			<div className="grid gap-6 sm:gap-8 md:grid-cols-2 lg:grid-cols-3">
				<section className="panel bg-wash p-5 sm:p-6 md:col-span-2 lg:col-span-1">
					<SectionHeading title="Where most of it comes from" />
					<div className="numeral text-6xl">{topShare}%</div>
					<p className="mt-4 mb-0">
						of your footprint comes from{" "}
						<strong>{kindLabel(top.kind).toLowerCase()}</strong>.
					</p>
					<p className="mt-3 mb-0 text-xs">
						{leverTip(top.kind)}{" "}
						<Link className="link" to="/reduce">
							More ways to cut it
						</Link>
					</p>
				</section>
				<section className="panel p-5 sm:p-6">
					<SectionHeading title="By interaction type" />
					<BarList
						data={kinds.map((k) => ({
							label: kindLabel(k.kind),
							value: co2(k.energyWh),
							display: formatKgCo2(co2(k.energyWh)),
						}))}
						title="Carbon footprint by interaction type"
					/>
				</section>
				<section className="panel p-5 sm:p-6">
					<SectionHeading title="By tool" />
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

			<div className="grid gap-x-10 gap-y-12 pt-6 lg:grid-cols-2">
				{insights.length > 0 && (
					<section className="lg:only:col-span-2">
						<SectionHeading title="Your top tips">
							<Link className="link" to="/insights">
								All insights →
							</Link>
						</SectionHeading>
						<InsightList gPerKwh={gPerKwh} insights={insights} />
					</section>
				)}
				{recent.length > 0 && (
					<section className="lg:only:col-span-2">
						<SectionHeading title="Recently logged">
							<Link className="link" search={{ page: 1 }} to="/history">
								All entries →
							</Link>
						</SectionHeading>
						<RecentList entries={recent} />
					</section>
				)}
			</div>
		</div>
	);
};

export const Route = createFileRoute("/_authed/dashboard")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(dashboardQuery(context.user.id));
	},
	head: () => ({ meta: [{ title: "My footprint · EcoQuery" }] }),
	component: Dashboard,
});
