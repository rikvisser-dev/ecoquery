import { createFileRoute, Link } from "@tanstack/react-router";

import { ShareBar } from "#/components/share-bar";
import { DATASET, record, SOURCE_COUNT } from "#/data";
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
import { seo } from "#/lib/site";

// Cuts a publisher name before its first bracket, comma or slash.
const PUBLISHER_SEPARATOR = /[(,/]/u;

const Section = ({
	n,
	title,
	children,
}: {
	n: string;
	title: string;
	children: React.ReactNode;
}) => (
	<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[14rem_1fr]">
		<div>
			<div className="kicker">{n}</div>
			<h2 className="display mt-2 text-3xl">{title}</h2>
		</div>
		<div className="min-w-0">{children}</div>
	</section>
);

/** Links to the documents behind a figure. */
const Basis = ({ ids }: { ids: readonly string[] }) => {
	const seen = new Set<string>();
	const sources = ids
		.map(record)
		.filter((d) => !seen.has(d.source.url) && seen.add(d.source.url));
	return (
		<span className="data">
			Based on:{" "}
			{sources.map((d, i) => (
				<span key={d.id}>
					{i > 0 && ", "}
					<a
						className="link"
						href={d.source.url}
						rel="noreferrer"
						target="_blank"
					>
						{d.source.publisher.split(PUBLISHER_SEPARATOR)[0].trim()}
					</a>
				</span>
			))}
		</span>
	);
};

const Methodology = () => {
	const vendor = DATASET.filter((d) => d.source.type === "vendor").length;
	const unchecked = DATASET.filter((d) => !d.verified).length;

	return (
		<div className="page-wrap py-16">
			<header className="max-w-3xl pb-14">
				<h1 className="display text-6xl sm:text-7xl">
					How the numbers are made
				</h1>
				<p className="mt-6 text-lg">
					Published figures for the same thing differ tenfold or more, and the
					lowest ones tend to come from the companies selling the product. So
					each figure here has the published low and high beside it, and each
					one names the sources it rests on.
				</p>
				<p className="mt-4 text-lg">
					<strong>When unsure, the higher figure.</strong> Where sources
					disagree and there is no way to tell which is right, the figure used
					is the upper end of the estimates for the typical case, not the
					middle. Where it is unclear whether something belongs in the footprint
					(training, water for power stations, which grid), it is counted. The
					single most extreme published case is shown as the high end of the
					range rather than used as the headline. The totals here are therefore
					deliberately on the high side, and higher than the companies&apos; own
					figures.
				</p>
				<p className="text-ink-soft mt-4">
					The estimates draw on{" "}
					<Link className="link text-ink" to="/data">
						a dataset of {DATASET.length} published figures
					</Link>{" "}
					from {SOURCE_COUNT} documents. Treat every total on this site as an
					order of magnitude.
				</p>
				<ShareBar className="mt-8" page="methodology" />
			</header>

			<Section n="01" title="Energy per use">
				<ul className="m-0 list-none p-0">
					{Object.entries(INTERACTION_TYPES).map(([kind, t]) => {
						const total = totalWhPerUnit(kind);
						const mid = impactFromEnergy(total);
						return (
							<li className="border-b-2 py-5 first:pt-0" key={kind}>
								<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
									<h3 className="m-0 text-lg font-bold">{t.label}</h3>
									<div className="flex items-baseline gap-3">
										<span className="numeral text-3xl">
											{formatEnergy(total)}
										</span>
										<span className="data">
											{t.trainingWh > 0
												? `${formatEnergy(t.whPerUnit)} to answer + ${formatEnergy(t.trainingWh)} training · `
												: ""}
											answering ranges {formatEnergy(t.lowWh)} to{" "}
											{formatEnergy(t.highWh)}
										</span>
									</div>
								</div>
								<p className="mt-2 max-w-[44rem]">{t.rationale}</p>
								<p className="data mt-1">
									At the figure used: {formatCo2(mid.co2g)},{" "}
									{formatWater(mid.waterMl)} of water per {t.unit}.
								</p>
								<p className="mt-1">
									<Basis ids={t.basis} />
								</p>
							</li>
						);
					})}
				</ul>
			</Section>

			<Section n="02" title="Training">
				<p className="m-0 max-w-[44rem]">
					Every text prompt carries <strong>{TRAINING.whPerPrompt} Wh</strong>{" "}
					as its share of the energy used to pretrain the model: OpenAI&apos;s
					figure for a recent flagship model, spread over the queries it had
					served by October 2026. It is the only published per-query figure, and
					a company self-report. OpenAI advises against adding it to the cost of
					answering; this site adds it, because the model was trained to serve
					those queries. It will fall as a model serves more queries, but it
					leaves out post-training and the experiments that come before a final
					run, which for one open model emitted more than the run itself. No
					comparable figure exists for image or video models, so none is added
					there.
				</p>
				<p className="mt-2">
					<Basis ids={[TRAINING.basis, "training-jmlr-1"]} />
				</p>
			</Section>

			<Section n="03" title="Carbon and water">
				<dl className="m-0 grid gap-8 sm:grid-cols-2">
					<div>
						<dt className="numeral text-5xl">
							{GRIDS[DEFAULT_GRID].gPerKwh} g
						</dt>
						<dd className="m-0 mt-3">
							CO₂e per kWh, the grids US data centres draw on, where most
							chatbot traffic is served. That is 48% above the US average and
							above the world average of {GRIDS.world.gPerKwh} g; OpenAI&apos;s
							own figures for its US sites work out at 455 to 517 g. This is
							location-based: it counts the electricity actually drawn, with no
							credit for certificates a company buys. Signed-in users can pick
							another grid.
						</dd>
						<dd className="m-0 mt-2">
							<Basis
								ids={[
									"grid-intensity-guidi-et-al-1",
									"grid-intensity-ember-1",
									"text-inference-openai-5",
								]}
							/>
						</dd>
					</div>
					<div>
						<dt className="numeral text-5xl">
							{(WATER.onsiteLPerKwh + WATER.electricityLPerKwh).toFixed(1)} L
						</dt>
						<dd className="m-0 mt-3">
							of water per kWh, in two parts:{" "}
							<strong>{WATER.onsiteLPerKwh} L</strong> for cooling at the data
							centre, Google&apos;s fleet average and the highest a company
							reports (others report from {WATER.onsiteRange[0]}; the US average
							is 0.36), and <strong>{WATER.electricityLPerKwh} L</strong>{" "}
							consumed generating the electricity, for the places US data
							centres are (older US averages give {WATER.electricityRange[0]} to
							3.14). Company per-prompt figures mostly count only the first
							part.
						</dd>
						<dd className="m-0 mt-2">
							<Basis
								ids={[
									WATER.onsiteBasis,
									"water-lawrence-berkeley-nation-4",
									WATER.electricityBasis,
									"water-arxiv-5",
								]}
							/>
						</dd>
					</div>
				</dl>
			</Section>

			<Section n="04" title="What is still left out">
				<p className="m-0 mb-6 max-w-[44rem]">
					The figures above cover answering a request and a share of training.
					They are still not the whole footprint.
				</p>
				<ul className="m-0 grid list-none gap-x-10 gap-y-7 p-0 sm:grid-cols-2">
					{EXCLUDED.map((x) => (
						<li className="border-t-2 pt-4" key={x.title}>
							<h3 className="m-0 font-bold">{x.title}</h3>
							<p className="mt-2">
								<span className="numeral mr-2 text-2xl">{x.figure}</span>
								{x.text}
							</p>
							<p className="mt-1">
								<Basis ids={[x.basis]} />
							</p>
						</li>
					))}
				</ul>
			</Section>

			<Section n="05" title="Chat exports">
				<p className="m-0 max-w-[44rem]">
					When you import a ChatGPT or Claude export with the ecoquery CLI, each
					assistant response counts as the kind of use its model belongs to,
					where the export names the model, and as one standard chat prompt (
					{formatEnergy(totalWhPerUnit("text-standard"))} with training) where
					it doesn&apos;t. Each generated image in a ChatGPT export counts as
					one image. Exports do not say how long a model worked, so long or
					reasoning-heavy conversations can be undercounted. The CLI reads the
					file on your computer; only daily counts are sent, and monthly totals
					are kept.
				</p>
			</Section>

			<Section n="06" title="The dataset">
				<p className="m-0 max-w-[44rem]">
					The dataset was compiled in December 2026 by reading each source and
					recording the figure with the sentence it appears in, what the source
					counted, and who published it. {vendor} of the {DATASET.length}{" "}
					figures are companies reporting on themselves and are marked as such.{" "}
					{unchecked} could only be read second-hand and are marked too. The
					collection was done with automated research tools, and a sample was
					re-checked against the original documents, so errors are possible:
					every record links to its source.
				</p>
				<p className="mt-5">
					<Link className="btn-secondary" to="/data">
						Browse or download the dataset
					</Link>
				</p>
			</Section>
		</div>
	);
};

export const Route = createFileRoute("/methodology")({
	head: () => seo("methodology"),
	component: Methodology,
});
