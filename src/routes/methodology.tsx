import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Basis } from "#/components/basis";
import { StatStrip } from "#/components/charts";
import { GitHubMark } from "#/components/github-button";
import { PixelIcon } from "#/components/pixel-icon";
import type { PageSection } from "#/components/section-nav";
import { SectionNav } from "#/components/section-nav";
import { ShareBar } from "#/components/share-bar";
import { DATASET, SOURCE_COUNT } from "#/data";
import type { GridKey, InteractionKind } from "#/lib/impact";
import {
	DEFAULT_GRID,
	EXCLUDED,
	formatCo2,
	formatEnergy,
	formatWater,
	GRIDS,
	INTERACTION_TYPES,
	impactFromEnergy,
	TRAINING,
	totalWhPerUnit,
	WATER,
} from "#/lib/impact";
import { seo, SOURCE_REPO } from "#/lib/site";

const SECTIONS: readonly PageSection[] = [
	{ id: "energy", label: "Energy per use" },
	{ id: "training", label: "Training" },
	{ id: "carbon-and-water", label: "Carbon and water" },
	{ id: "left-out", label: "What is still left out" },
	{ id: "chat-exports", label: "Chat exports" },
	{ id: "dataset", label: "The dataset" },
];

const KINDS = Object.entries(INTERACTION_TYPES) as [
	InteractionKind,
	(typeof INTERACTION_TYPES)[InteractionKind],
][];
const TEXT_KINDS = KINDS.filter(([, t]) => t.trainingWh > 0);

/** The energy chart's log axis, in Wh: from below the lowest published figure to above the highest. */
const AXIS_MIN_WH = 0.01;
const AXIS_MAX_WH = 2000;
const AXIS_TICKS = [
	{ wh: 0.01, label: "0.01" },
	{ wh: 0.1, label: "0.1" },
	{ wh: 1, label: "1" },
	{ wh: 10, label: "10" },
	{ wh: 100, label: "100" },
	{ wh: 1000, label: "1,000" },
] as const;

/** Where a figure sits along the log axis, as a percentage of its width. */
const axisPercent = (wh: number): number =>
	((Math.log10(wh) - Math.log10(AXIS_MIN_WH)) /
		(Math.log10(AXIS_MAX_WH) - Math.log10(AXIS_MIN_WH))) *
	100;

/** Ticks hang centred under their line, except the first, which stays inside the chart. */
const tickAlign = (i: number): string => (i === 0 ? "" : "-translate-x-1/2");

const percent = (part: number, whole: number) =>
	`${Math.round((part / whole) * 100)}%`;

const Section = ({
	children,
	id,
	n,
	title,
}: {
	children: ReactNode;
	id: string;
	n: string;
	title: string;
}) => (
	<section
		aria-labelledby={`${id}-title`}
		className="scroll-mt-28 border-t-2 py-12 first:border-t-0 first:pt-0"
		id={id}
	>
		<div className="kicker">{n}</div>
		<h2
			className="display mt-3 mb-8 text-4xl sm:text-5xl"
			id={`${id}-title`}
			tabIndex={-1}
		>
			{title}
		</h2>
		{children}
	</section>
);

/** The three rules behind every figure, set apart from the introduction. */
const Principle = () => (
	<aside
		aria-labelledby="principle-title"
		className="panel p-6 shadow-[6px_6px_0_var(--color-ink)] sm:p-7"
	>
		<div className="kicker">The rule</div>
		<h2 className="display mt-3 text-3xl" id="principle-title">
			When unsure, the higher figure
		</h2>
		<ol className="m-0 mt-5 grid list-none gap-4 p-0">
			{[
				"Where sources disagree and there is no way to tell which is right, the figure used is the upper end of the estimates for the typical case, not the middle.",
				"Where it is unclear whether something belongs in the footprint (training, water for power stations, which grid), it is counted.",
				"The single most extreme published case is shown as the high end of the range rather than used as the headline.",
			].map((rule, i) => (
				<li className="grid grid-cols-[2rem_1fr] gap-2" key={rule}>
					<span className="numeral text-2xl">{i + 1}</span>
					<span>{rule}</span>
				</li>
			))}
		</ol>
		<p className="bg-highlight m-0 mt-6 border-t-2 px-3 py-2.5 text-sm">
			The totals here are therefore deliberately on the high side, and higher
			than the companies&apos; own figures.
		</p>
	</aside>
);

/**
 * Each kind of use on one log axis: the published range for answering as a
 * dithered band, the figure used as a solid mark.
 */
const RangeChart = () => (
	<figure className="panel m-0 p-5 sm:p-7">
		<figcaption className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
			<span className="font-bold">Energy to answer one request</span>
			<span className="data text-ink-soft flex flex-wrap items-center gap-x-4">
				<span className="inline-flex items-center gap-1.5">
					<span className="dither-50 inline-block h-2.5 w-5" />
					published range
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="bg-ink inline-block h-3.5 w-1" />
					figure used
				</span>
				<span>Wh, log scale: each step is ten times the last</span>
			</span>
		</figcaption>
		<div aria-hidden="true" className="grid gap-5">
			{KINDS.map(([kind, t]) => {
				const from = axisPercent(t.lowWh);
				const to = axisPercent(t.highWh);
				return (
					<div
						className="grid gap-x-6 gap-y-2 sm:grid-cols-[14.5rem_1fr] sm:items-center"
						key={kind}
					>
						<div className="flex items-center gap-2.5">
							<PixelIcon name={kind} size={22} />
							<span className="text-sm font-bold">{t.label}</span>
						</div>
						<div className="bg-shade relative h-4">
							{AXIS_TICKS.map((tick) => (
								<span
									className="bg-ink/15 absolute inset-y-0 w-px"
									key={tick.wh}
									style={{ left: `${axisPercent(tick.wh)}%` }}
								/>
							))}
							<span
								className="dither-50 absolute inset-y-0"
								style={{ left: `${from}%`, width: `${to - from}%` }}
							/>
							<span
								className="bg-ink absolute -inset-y-1.5 w-1 -translate-x-1/2"
								style={{ left: `${axisPercent(t.whPerUnit)}%` }}
							/>
						</div>
					</div>
				);
			})}
			<div className="grid gap-x-6 sm:grid-cols-[14.5rem_1fr]">
				<span className="max-sm:hidden" />
				<div className="caption relative h-4">
					{AXIS_TICKS.map((tick, i) => (
						<span
							className={`absolute top-0 whitespace-nowrap ${tickAlign(i)}`}
							key={tick.wh}
							style={{ left: `${axisPercent(tick.wh)}%` }}
						>
							{tick.label}
						</span>
					))}
				</div>
			</div>
		</div>
		<div className="sr-only">
			<table>
				<caption>Energy to answer one request, in watt-hours</caption>
				<thead>
					<tr>
						<th scope="col">Kind of use</th>
						<th scope="col">Figure used</th>
						<th scope="col">Published low</th>
						<th scope="col">Published high</th>
					</tr>
				</thead>
				<tbody>
					{KINDS.map(([kind, t]) => (
						<tr key={kind}>
							<th scope="row">{t.label}</th>
							<td>{formatEnergy(t.whPerUnit)}</td>
							<td>{formatEnergy(t.lowWh)}</td>
							<td>{formatEnergy(t.highWh)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	</figure>
);

const KindCard = ({
	kind,
	t,
}: {
	kind: InteractionKind;
	t: (typeof INTERACTION_TYPES)[InteractionKind];
}) => {
	const total = totalWhPerUnit(kind);
	const mid = impactFromEnergy(total);
	return (
		<li className="grid grid-cols-[32px_1fr] gap-x-4 border-t-2 py-7 sm:grid-cols-[44px_1fr] sm:gap-x-6">
			<PixelIcon className="max-w-full" name={kind} size={44} />
			<div className="min-w-0">
				<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
					<h3 className="m-0 text-xl font-bold">{t.label}</h3>
					<span className="numeral text-4xl">
						{formatEnergy(total)}
						<span className="data text-ink-soft ml-1.5 font-normal">
							/ {t.unit}
						</span>
					</span>
				</div>
				<p className="data text-ink-soft m-0 mt-1">
					{t.trainingWh > 0
						? `${formatEnergy(t.whPerUnit)} to answer + ${formatEnergy(t.trainingWh)} training · `
						: ""}
					answering ranges {formatEnergy(t.lowWh)} to {formatEnergy(t.highWh)}
				</p>
				<p className="mt-3 mb-0 max-w-[44rem]">{t.rationale}</p>
				<p className="data m-0 mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
					<span className="caption">At the figure used</span>
					<span className="inline-flex items-center gap-1.5">
						<PixelIcon name="cloud" />
						{formatCo2(mid.co2g)}
					</span>
					<span className="inline-flex items-center gap-1.5">
						<PixelIcon name="drop" />
						{formatWater(mid.waterMl)} of water
					</span>
					<span className="text-ink-soft">per {t.unit}</span>
				</p>
				<p className="m-0 mt-2">
					<Basis ids={t.basis} />
				</p>
			</div>
		</li>
	);
};

/** How much of each text prompt is its share of training. */
const TrainingShare = () => (
	<figure className="m-0">
		<figcaption className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
			<span className="font-bold">
				How much of each text prompt is training
			</span>
			<span className="data text-ink-soft flex flex-wrap gap-x-4">
				<span className="inline-flex items-center gap-1.5">
					<span className="bg-ink inline-block h-2.5 w-5" />
					answering
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="dither-50 inline-block h-2.5 w-5" />
					training
				</span>
			</span>
		</figcaption>
		<ul className="m-0 grid list-none gap-4 p-0">
			{TEXT_KINDS.map(([kind, t]) => {
				const total = totalWhPerUnit(kind);
				return (
					<li key={kind}>
						<div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
							<span>{t.label}</span>
							<span className="data">
								{percent(t.trainingWh, total)} training, of{" "}
								{formatEnergy(total)}
							</span>
						</div>
						<div className="flex h-4 border-2">
							<span
								className="bg-ink"
								style={{ width: percent(t.whPerUnit, total) }}
							/>
							<span className="dither-50 flex-1" />
						</div>
					</li>
				);
			})}
		</ul>
	</figure>
);

const GRID_ORDER: GridKey[] = Object.keys(GRIDS) as GridKey[];
GRID_ORDER.sort((a, b) => GRIDS[b].gPerKwh - GRIDS[a].gPerKwh);
const GRID_MAX = GRIDS[GRID_ORDER[0]].gPerKwh;

/** The grid used beside the others a signed-in user can pick. */
const GridBars = () => (
	<figure className="m-0 mt-6">
		<figcaption className="caption mb-3">
			Grids compared, g CO₂e per kWh
		</figcaption>
		<ul className="m-0 grid list-none gap-2.5 p-0">
			{GRID_ORDER.map((key) => {
				const grid = GRIDS[key];
				const used = key === DEFAULT_GRID;
				return (
					<li key={key}>
						<div
							className={`mb-1 flex items-baseline justify-between gap-4 text-xs ${used ? "font-bold" : ""}`}
						>
							<span>
								{grid.label}
								{used ? " (used here)" : ""}
							</span>
							<span className="font-mono tabular-nums">{grid.gPerKwh}</span>
						</div>
						<div className="dither-25 h-2">
							<div
								className={`h-full ${used ? "bg-stamp" : "bg-ink"}`}
								style={{ width: percent(grid.gPerKwh, GRID_MAX) }}
							/>
						</div>
					</li>
				);
			})}
		</ul>
	</figure>
);

/** The two parts of the water figure, and the one companies mostly count. */
const WaterSplit = () => {
	const total = WATER.onsiteLPerKwh + WATER.electricityLPerKwh;
	return (
		<figure className="m-0 mt-6">
			<figcaption className="caption mb-3">
				Litres per kWh, in two parts
			</figcaption>
			<div className="flex h-8 border-2">
				<span
					className="bg-ink"
					style={{ width: percent(WATER.onsiteLPerKwh, total) }}
				/>
				<span className="dither-50 flex-1" />
			</div>
			<div className="mt-2 grid grid-cols-2 gap-4 text-xs">
				<span>
					<b>{WATER.onsiteLPerKwh} L</b> cooling at the data centre. Company
					per-prompt figures mostly count only this.
				</span>
				<span className="text-right">
					<b>{WATER.electricityLPerKwh} L</b> generating the electricity
				</span>
			</div>
		</figure>
	);
};

const FLOW = [
	{
		title: "Your ChatGPT or Claude export",
		text: "Stays on your computer.",
	},
	{
		title: "The ecoquery CLI reads it there",
		text: "Each assistant response is counted by the kind of use of its model.",
	},
	{
		title: "Only daily counts are sent",
		text: "Per model. Monthly totals are kept.",
	},
] as const;

/** What happens to a chat export, step by step. */
const ExportFlow = () => (
	<ol className="m-0 mb-8 grid list-none gap-3 p-0 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-stretch">
		{FLOW.map((step, i) => (
			<li className="contents" key={step.title}>
				{i > 0 && (
					<span
						aria-hidden="true"
						className="numeral self-center justify-self-center text-2xl max-sm:rotate-90"
					>
						→
					</span>
				)}
				<div
					className={`border-2 p-4 ${i === FLOW.length - 1 ? "bg-highlight" : "bg-card"}`}
				>
					<div className="caption">Step {i + 1}</div>
					<div className="mt-2 font-bold">{step.title}</div>
					<p className="text-ink-soft m-0 mt-1 text-sm">{step.text}</p>
				</div>
			</li>
		))}
	</ol>
);

const Methodology = () => {
	const vendor = DATASET.filter((d) => d.source.type === "vendor").length;
	const unchecked = DATASET.filter((d) => !d.verified).length;

	return (
		<div className="page-wrap py-16">
			<header className="grid items-start gap-12 pb-16 lg:grid-cols-[1.15fr_0.85fr]">
				<div>
					<h1 className="display text-6xl sm:text-7xl">
						How the numbers are made
					</h1>
					<p className="mt-6 max-w-[40rem] text-lg">
						Published figures for the same thing differ tenfold or more, and the
						lowest ones tend to come from the companies selling the product. So
						each figure here has the published low and high beside it, and each
						one names the sources it rests on.
					</p>
					<p className="text-ink-soft mt-4 max-w-[40rem]">
						The estimates draw on{" "}
						<Link className="link text-ink" to="/data">
							a dataset of {DATASET.length} published figures
						</Link>{" "}
						from {SOURCE_COUNT} documents. Treat every total on this site as an
						order of magnitude.
					</p>
					<ShareBar className="mt-8" page="methodology" />
				</div>
				<Principle />
			</header>

			<div className="grid gap-10 border-t-2 pt-10 lg:grid-cols-[11rem_1fr] lg:gap-14">
				<SectionNav label="Methodology sections" sections={SECTIONS} />

				<div className="min-w-0">
					<Section id="energy" n="01" title="Energy per use">
						<RangeChart />
						<ul className="m-0 mt-10 list-none border-b-2 p-0">
							{KINDS.map(([kind, t]) => (
								<KindCard key={kind} kind={kind} t={t} />
							))}
						</ul>
					</Section>

					<Section id="training" n="02" title="Training">
						<div className="grid gap-10 xl:grid-cols-[1fr_22rem]">
							<div>
								<p className="numeral m-0 text-6xl">
									{TRAINING.whPerPrompt} Wh
								</p>
								<p className="caption mt-2 mb-6">Added to every text prompt</p>
								<p className="m-0 max-w-[44rem]">
									Every text prompt carries{" "}
									<strong>{TRAINING.whPerPrompt} Wh</strong> as its share of the
									energy used to pretrain the model: OpenAI&apos;s figure for a
									recent flagship model, spread over the queries it had served
									by October 2026. It is the only published per-query figure,
									and a company self-report. OpenAI advises against adding it to
									the cost of answering; this site adds it, because the model
									was trained to serve those queries. It will fall as a model
									serves more queries, but it leaves out post-training and the
									experiments that come before a final run, which for one open
									model emitted more than the run itself. No per-image figure
									exists. For video, one modelling study puts training at about
									a third of the electricity video services use, but it rests on
									assumed retraining rates, so nothing is added for images or
									video.
								</p>
								<p className="m-0 mt-3">
									<Basis
										ids={[
											TRAINING.basis,
											"training-jmlr-1",
											"training-coignion-video-1",
										]}
									/>
								</p>
							</div>
							<TrainingShare />
						</div>
					</Section>

					<Section id="carbon-and-water" n="03" title="Carbon and water">
						<dl className="m-0 grid gap-6 xl:grid-cols-2">
							<div className="panel p-5 sm:p-6">
								<dt>
									<span className="caption flex items-center gap-2">
										<PixelIcon name="cloud" />
										Carbon
									</span>
									<span className="numeral mt-4 block text-6xl">
										{GRIDS[DEFAULT_GRID].gPerKwh} g
									</span>
								</dt>
								<dd className="m-0 mt-3">
									CO₂e per kWh, the grids US data centres draw on, where most
									chatbot traffic is served. That is 48% above the US average
									and above the world average of {GRIDS.world.gPerKwh} g;
									OpenAI&apos;s own figures for its US sites work out at 455 to
									517 g. This is location-based: it counts the electricity
									actually drawn, with no credit for certificates a company
									buys. Signed-in users can pick another grid.
									<GridBars />
								</dd>
								<dd className="m-0 mt-4">
									<Basis
										ids={[
											"grid-intensity-guidi-et-al-1",
											"grid-intensity-ember-1",
											"text-inference-openai-5",
										]}
									/>
								</dd>
							</div>
							<div className="panel p-5 sm:p-6">
								<dt>
									<span className="caption flex items-center gap-2">
										<PixelIcon name="drop" />
										Water
									</span>
									<span className="numeral mt-4 block text-6xl">
										{(WATER.onsiteLPerKwh + WATER.electricityLPerKwh).toFixed(
											1
										)}{" "}
										L
									</span>
								</dt>
								<dd className="m-0 mt-3">
									of water per kWh, in two parts:{" "}
									<strong>{WATER.onsiteLPerKwh} L</strong> for cooling at the
									data centre, Google&apos;s fleet average and the highest a
									company reports (others report from {WATER.onsiteRange[0]};
									the US average is 0.36 and the EU average 0.58), and{" "}
									<strong>{WATER.electricityLPerKwh} L</strong> consumed
									generating the electricity, for the places US data centres are
									(older US averages give {WATER.electricityRange[0]} to 3.14).
									Company per-prompt figures mostly count only the first part.
									<WaterSplit />
								</dd>
								<dd className="m-0 mt-4">
									<Basis
										ids={[
											WATER.onsiteBasis,
											"water-lawrence-berkeley-nation-4",
											"water-european-commission-1",
											"water-aws-1",
											WATER.electricityBasis,
											"water-arxiv-5",
										]}
									/>
								</dd>
							</div>
						</dl>
					</Section>

					<Section id="left-out" n="04" title="What is still left out">
						<p className="m-0 mb-8 max-w-[44rem] text-lg">
							The figures above cover answering a request and a share of
							training. They are still not the whole footprint.
						</p>
						<ul className="m-0 grid list-none gap-x-10 p-0 md:grid-cols-2">
							{EXCLUDED.map((x) => (
								<li className="border-t-2 py-6" key={x.title}>
									<div className="numeral text-[52px]">{x.figure}</div>
									<h3 className="m-0 mt-4 font-bold">{x.title}</h3>
									<p className="mt-1 mb-0">{x.text}</p>
									<p className="m-0 mt-2">
										<Basis ids={[x.basis]} />
									</p>
								</li>
							))}
						</ul>
					</Section>

					<Section id="chat-exports" n="05" title="Chat exports">
						<ExportFlow />
						<p className="m-0 max-w-[44rem]">
							When you import a ChatGPT or Claude export with the ecoquery CLI,
							each assistant response counts as the kind of use its model
							belongs to, where the export names the model, and as one standard
							chat prompt ({formatEnergy(totalWhPerUnit("text-standard"))} with
							training) where it doesn&apos;t. Each generated image in a ChatGPT
							export counts as one image. Exports do not say how long a model
							worked, so long or reasoning-heavy conversations can be
							undercounted. The CLI reads the file on your computer; only daily
							counts are sent, and monthly totals are kept.
						</p>
					</Section>

					<Section id="dataset" n="06" title="The dataset">
						<StatStrip
							items={[
								{
									label: "Published figures",
									value: DATASET.length,
									hint: `From ${SOURCE_COUNT} documents`,
								},
								{
									label: "Self-reports",
									value: vendor,
									hint: "Companies reporting on themselves, marked as such",
								},
								{
									label: "Read second-hand",
									value: unchecked,
									hint: "Could not be read at the source, marked too",
								},
							]}
						/>
						<p className="m-0 mt-8 max-w-[44rem]">
							The dataset was compiled in December 2026 by reading each source
							and recording the figure with the sentence it appears in, what the
							source counted, and who published it. {vendor} of the{" "}
							{DATASET.length} figures are companies reporting on themselves and
							are marked as such. {unchecked} could only be read second-hand and
							are marked too. The collection was done with automated research
							tools, and a sample was re-checked against the original documents,
							so errors are possible: every record links to its source.
						</p>
						<p className="mt-6 flex flex-wrap gap-3">
							<Link className="btn-secondary" to="/data">
								Browse or download the dataset
							</Link>
							<a
								className="btn-secondary"
								href={`${SOURCE_REPO.url}/blob/main/src/lib/impact.ts`}
								rel="noopener"
							>
								<GitHubMark />
								See the code behind the estimates
							</a>
						</p>
					</Section>
				</div>
			</div>
		</div>
	);
};

export const Route = createFileRoute("/methodology")({
	head: () => seo("methodology"),
	component: Methodology,
});
