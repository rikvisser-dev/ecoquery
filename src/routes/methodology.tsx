import { createFileRoute, Link } from "@tanstack/react-router";
import { ShareBar } from "#/components/share-bar";
import { DATASET, record, SOURCE_COUNT } from "#/data";
import {
	EXCLUDED,
	formatCo2,
	formatEnergy,
	formatWater,
	GRID_G_CO2_PER_KWH,
	INTERACTION_TYPES,
	impactFromEnergy,
	WATER,
} from "#/lib/impact";
import { seo } from "#/lib/site";

export const Route = createFileRoute("/methodology")({
	head: () => seo("methodology"),
	component: Methodology,
});

function Section({
	n,
	title,
	children,
}: {
	n: string;
	title: string;
	children: React.ReactNode;
}) {
	return (
		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[14rem_1fr]">
			<div>
				<div className="kicker">{n}</div>
				<h2 className="display mt-2 text-3xl">{title}</h2>
			</div>
			<div className="min-w-0">{children}</div>
		</section>
	);
}

/** Links to the documents behind a figure. */
function Basis({ ids }: { ids: readonly string[] }) {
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
						href={d.source.url}
						target="_blank"
						rel="noreferrer"
						className="link"
					>
						{d.source.publisher.split(/[(,/]/)[0].trim()}
					</a>
				</span>
			))}
		</span>
	);
}

function Methodology() {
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
					each figure here is a central estimate with the published low and high
					beside it, and each one names the sources it rests on.
				</p>
				<p className="mt-4 text-ink-soft">
					The estimates draw on{" "}
					<Link to="/data" className="link text-ink">
						a dataset of {DATASET.length} published figures
					</Link>{" "}
					from {SOURCE_COUNT} documents. Treat every total on this site as an
					order of magnitude.
				</p>
				<ShareBar page="methodology" className="mt-8" />
			</header>

			<Section n="01" title="Energy per use">
				<ul className="m-0 list-none p-0">
					{Object.entries(INTERACTION_TYPES).map(([kind, t]) => {
						const mid = impactFromEnergy(t.whPerUnit);
						return (
							<li key={kind} className="border-b-2 py-5 first:pt-0">
								<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
									<h3 className="m-0 text-lg font-bold">{t.label}</h3>
									<div className="flex items-baseline gap-3">
										<span className="numeral text-3xl">
											{formatEnergy(t.whPerUnit)}
										</span>
										<span className="data">
											range {formatEnergy(t.lowWh)} to {formatEnergy(t.highWh)}
										</span>
									</div>
								</div>
								<p className="mt-2 max-w-[44rem]">{t.rationale}</p>
								<p className="data mt-1">
									At the central figure: {formatCo2(mid.co2g)},{" "}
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

			<Section n="02" title="Carbon and water">
				<dl className="m-0 grid gap-8 sm:grid-cols-2">
					<div>
						<dt className="numeral text-5xl">{GRID_G_CO2_PER_KWH} g</dt>
						<dd className="m-0 mt-3">
							CO₂e per kWh, the world average grid in 2025. This is
							location-based: it counts the electricity actually drawn, with no
							credit for certificates a company buys. Signed-in users can pick
							another grid.
						</dd>
						<dd className="m-0 mt-2">
							<Basis ids={["grid-intensity-ember-1"]} />
						</dd>
					</div>
					<div>
						<dt className="numeral text-5xl">
							{(WATER.onsiteLPerKwh + WATER.electricityLPerKwh).toFixed(1)} L
						</dt>
						<dd className="m-0 mt-3">
							of water per kWh, in two parts:{" "}
							<strong>{WATER.onsiteLPerKwh} L</strong> for cooling at the data
							centre (companies report {WATER.onsiteRange[0]} to{" "}
							{WATER.onsiteRange[1]}) and{" "}
							<strong>{WATER.electricityLPerKwh} L</strong> consumed generating
							the electricity (sources give {WATER.electricityRange[0]} to{" "}
							{WATER.electricityRange[1]}). Company per-prompt figures count
							only the first part.
						</dd>
						<dd className="m-0 mt-2">
							<Basis ids={[WATER.onsiteBasis, WATER.electricityBasis]} />
						</dd>
					</div>
				</dl>
			</Section>

			<Section n="03" title="What is left out">
				<p className="m-0 mb-6 max-w-[44rem]">
					The figures above cover the electricity and water for answering a
					request. They are not the whole footprint.
				</p>
				<ul className="m-0 grid list-none gap-x-10 gap-y-7 p-0 sm:grid-cols-2">
					{EXCLUDED.map((x) => (
						<li key={x.title} className="border-t-2 pt-4">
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

			<Section n="04" title="Chat exports">
				<p className="m-0 max-w-[44rem]">
					When you import a ChatGPT or Claude export, each assistant response is
					counted as one standard chat prompt, and each generated image in a
					ChatGPT export as one image. Exports do not say which model answered
					or how long it worked, so long or reasoning-heavy conversations are
					undercounted. The file is read in your browser; only daily counts are
					sent, and monthly totals are kept.
				</p>
			</Section>

			<Section n="05" title="The dataset">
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
					<Link to="/data" className="btn-secondary">
						Browse or download the dataset
					</Link>
				</p>
			</Section>
		</div>
	);
}
