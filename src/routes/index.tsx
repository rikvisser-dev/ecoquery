import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Globe, HillsScene, PlantScene } from "#/components/dither-scene";
import { KindPicker } from "#/components/kind-picker";
import { PixelIcon } from "#/components/pixel-icon";
import { Receipt } from "#/components/receipt";
import { Reveal } from "#/components/reveal";
import { ShareBar } from "#/components/share-bar";
import { DATASET, record } from "#/data";
import {
	AVERAGE_QUERY,
	comparison,
	EQUIVALENTS,
	EXCLUDED,
	formatCo2,
	formatEnergy,
	formatWater,
	INTERACTION_TYPES,
	type InteractionKind,
	impactFromEnergy,
} from "#/lib/impact";
import { seo } from "#/lib/site";

export const Route = createFileRoute("/")({
	head: () => seo("home"),
	component: Home,
});

const STANDARD = INTERACTION_TYPES["text-standard"];
const PER_DAY = 20;

/**
 * The receipt sizes on offer. The default is the average query, not the
 * short one: averages are what usage adds up to. `year` sets how far the
 * Climate Crisis headline has melted (its axis runs 1979 to 2050): the bigger
 * the bill, the more it goes.
 */
const MODES = {
	short: {
		button: "A short question",
		item: `1 × ${STANDARD.label.toLowerCase()}, the typical case`,
		energyWh: STANDARD.whPerUnit,
		year: 1979,
	},
	average: {
		button: "Average query",
		item: "1 × average ChatGPT or Codex query (OpenAI, July 2026)",
		energyWh: AVERAGE_QUERY.whPerUnit,
		year: 1998,
	},
	year: {
		button: "A year of them",
		item: `${PER_DAY} average queries a day, for 365 days`,
		energyWh: AVERAGE_QUERY.whPerUnit * PER_DAY * 365,
		year: 2050,
	},
} as const;

type Mode = keyof typeof MODES;

/** Rounds to two significant figures, for "about 370 prompts". */
function roughly(n: number): string {
	const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
	return (Math.round(n / magnitude) * magnitude).toLocaleString();
}

function Home() {
	const { session } = Route.useRouteContext();
	const [mode, setMode] = useState<Mode>("average");
	const current = MODES[mode];

	return (
		<>
			<Tape />

			<section className="page-wrap grid items-start gap-8 py-16 lg:grid-cols-[1.1fr_0.9fr]">
				<div>
					<h1
						className="melt text-[clamp(34px,5vw,70px)]"
						style={{ "--year": current.year } as React.CSSProperties}
					>
						<span className="block">What does</span>
						<span className="block">a prompt</span>
						<span className="block">cost the</span>
						<span className="block">planet?</span>
					</h1>
					<p className="mt-8 max-w-[34rem] text-lg">
						The average ChatGPT query uses {AVERAGE_QUERY.whPerUnit} Wh, by
						OpenAI's own count. The figure usually quoted, about{" "}
						{STANDARD.whPerUnit} Wh, is one short question. Long chats,
						reasoning and coding agents are where most of the energy goes, and
						they are what the average is made of.{" "}
						<Link to="/data" className="link">
							All {DATASET.length} figures
						</Link>
					</p>
					<div className="caption mt-9 mb-2.5">Print a receipt for</div>
					{/* biome-ignore lint/a11y/useSemanticElements: a fieldset would restyle the segmented control */}
					<div className="seg" role="group" aria-label="Receipt amount">
						{(Object.keys(MODES) as Mode[]).map((m) => (
							<button
								key={m}
								type="button"
								aria-pressed={mode === m}
								onClick={() => setMode(m)}
							>
								{MODES[m].button}
							</button>
						))}
					</div>
				</div>
				<div className="stage">
					<Globe className="stage-globe" />
					<div className="stage-hint" aria-hidden>
						↺ drag to spin
					</div>
					<Receipt
						shared
						printKey={mode}
						item={current.item}
						energyWh={current.energyWh}
						footnote={comparison(current.energyWh)}
					/>
				</div>
			</section>

			<Scale />

			<div className="border-y-2 bg-wash">
				<PlantScene />
			</div>
			<div className="page-wrap caption flex flex-wrap justify-between gap-x-6 pt-2">
				<span>Fig. 1 · A data centre at night</span>
				<span>Electricity runs the chips. Water cools them.</span>
			</div>

			<Share />
			<LeftOut />
			<Elsewhere />
			<Calculator />

			<div className="page-wrap pt-16 pb-20">
				<ShareBar page="home" />
			</div>

			<section className="border-t-2 bg-wash">
				<div className="page-wrap grid items-end gap-8 pt-20 pb-12 lg:grid-cols-[1.2fr_0.8fr]">
					<div>
						<h2 className="display text-[clamp(40px,5.4vw,76px)]">
							Count your own
						</h2>
						<p className="mt-5 max-w-[34rem] text-lg">
							Import your ChatGPT or Claude history, or log usage by hand. The
							export file is read in your browser and only the counts are
							stored.
						</p>
					</div>
					<div className="lg:justify-self-end">
						<Link
							to={session ? "/dashboard" : "/signup"}
							className="btn-primary mr-2 mb-2 !px-6 !py-3.5 !text-[13px]"
						>
							{session ? "Open my footprint" : "Create an account"}
						</Link>
					</div>
				</div>
				<HillsScene />
			</section>
		</>
	);
}

function Tape() {
	const per = impactFromEnergy(AVERAGE_QUERY.whPerUnit);
	const items = [
		["Average query", `≈ ${formatEnergy(per.energyWh)}`],
		["A short one", `≈ ${formatEnergy(STANDARD.whPerUnit)}`],
		["Carbon", `≈ ${formatCo2(per.co2g)} per average query`],
		["Water", `≈ ${formatWater(per.waterMl)} per average query`],
		["Data centres", "≈ 1.5% of world electricity"],
		["×2", "by 2030"],
		["", "Estimates, not measurements"],
	];
	// Repeated so the strip can loop seamlessly at -50%.
	const strip = [0, 1, 2, 3].flatMap((copy) =>
		items.map(([label, text]) => ({ key: `${copy}-${text}`, label, text })),
	);
	return (
		<div className="tape" aria-hidden>
			<div>
				{strip.map((s) => (
					<span key={s.key}>
						{s.label && <b>{s.label} </b>}
						{s.text}
						<span className="!mr-0 !ml-9">▚</span>
					</span>
				))}
			</div>
		</div>
	);
}

/** How interaction types compare, as multiples of a short text prompt. */
function Scale() {
	const types = Object.entries(INTERACTION_TYPES) as [
		InteractionKind,
		(typeof INTERACTION_TYPES)[InteractionKind],
	][];
	const base = INTERACTION_TYPES["text-short"].whPerUnit;
	const max = Math.max(...types.map(([, t]) => t.whPerUnit));

	return (
		<section className="border-t-2 py-20">
			<Reveal className="page-wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr]">
				<div>
					<h2 className="display text-[clamp(36px,4.6vw,64px)]">
						One video clip costs {Math.round(max / base).toLocaleString()} short
						prompts
					</h2>
					<p className="mt-6 max-w-[30rem] text-lg">
						Energy per use, as multiples of a short text prompt. What you ask
						for matters far more than how often you ask.
					</p>
				</div>

				<ol className="m-0 list-none border-b-2 p-0">
					{types.map(([kind, t], i) => (
						<li
							key={kind}
							className="scale-row grid grid-cols-[36px_5rem_1fr] items-center gap-4 border-t-2 py-4 sm:grid-cols-[44px_8.5rem_1fr]"
							style={{ "--i": i } as React.CSSProperties}
						>
							<PixelIcon name={kind} size={44} className="max-w-full" />
							<span className="numeral text-4xl sm:text-[52px]">
								{Math.round(t.whPerUnit / base).toLocaleString()}×
							</span>
							<div className="min-w-0">
								<div className="flex flex-wrap items-baseline justify-between gap-x-4 font-bold">
									{t.label}
									<span className="data font-normal whitespace-nowrap">
										{formatEnergy(t.whPerUnit)} / {t.unit}
									</span>
								</div>
								<div className="scale-bar dither-25 mt-2 h-3.5">
									<div
										style={
											{
												"--w": `${Math.max((t.whPerUnit / max) * 100, 0.6)}%`,
												"--i": i,
											} as React.CSSProperties
										}
									/>
								</div>
							</div>
						</li>
					))}
				</ol>
			</Reveal>
		</section>
	);
}

const SQUARES = Array.from({ length: 200 }, (_, n) => n);

/** Data centres' share of world electricity, as 3 squares in 200. */
function Share() {
	return (
		<section className="mt-16 border-y-2 bg-highlight py-20">
			<Reveal className="page-wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr]">
				<div>
					<div className="melt text-[clamp(64px,9vw,128px)] leading-[0.9]">
						≈1.5%
					</div>
					<p className="mt-8 max-w-[30rem] text-lg">
						of the world's electricity went to data centres in 2024, about 415
						TWh. That is 3 of these 200 squares. Demand is projected to roughly
						double by 2030, to around 945 TWh.
					</p>
					<p className="mt-4 max-w-[30rem]">
						Two things move the carbon and water behind a prompt more than
						anything else: the grid the data centre runs on, and where its
						cooling water comes from. A coal-heavy grid emits several times more
						per prompt than a hydro or solar one.
					</p>
					<p className="mt-4 max-w-[30rem]">
						The world average hides where it lands. Data centres used 23% of
						Ireland's metered electricity in 2025, and 4.4% of the United
						States' in 2023, projected to reach 6.7 to 12% by 2028.
					</p>
					<p className="caption mt-6">
						Sources: IEA, Ireland CSO, US Department of Energy ·{" "}
						<Link to="/data" className="link">
							The dataset
						</Link>
					</p>
				</div>
				<div
					className="grid200 grid grid-cols-[repeat(20,1fr)] gap-1 self-center"
					role="img"
					aria-label="200 squares, 3 of them filled"
				>
					{SQUARES.map((n) => (
						<span
							key={n}
							className={n < 3 ? "on" : undefined}
							style={{ "--n": n } as React.CSSProperties}
						/>
					))}
				</div>
			</Reveal>
		</section>
	);
}

/** What the per-prompt figures do not cover, each with its source. */
function LeftOut() {
	return (
		<section className="page-wrap pt-20">
			<h2 className="display max-w-[18ch] text-[clamp(36px,4.6vw,64px)]">
				What these numbers leave out
			</h2>
			<p className="mt-5 max-w-[34rem] text-lg">
				A per-prompt figure covers answering one request. The rest of the
				footprint sits outside it.
			</p>
			<ul className="m-0 mt-10 grid list-none gap-x-10 p-0 md:grid-cols-2">
				{EXCLUDED.map((x) => {
					const source = record(x.basis).source;
					return (
						<li key={x.title} className="border-t-2 py-6">
							<div className="numeral text-[52px]">{x.figure}</div>
							<h3 className="m-0 mt-4 font-bold">{x.title}</h3>
							<p className="mt-1 max-w-[30rem]">{x.text}</p>
							<a
								href={source.url}
								target="_blank"
								rel="noreferrer"
								className="caption link mt-3 inline-block"
							>
								{source.publisher.split(/[(,/]/)[0].trim()},{" "}
								{source.published.slice(0, 4)}
							</a>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** Everyday things, priced in standard chat prompts. */
function Elsewhere() {
	const perPrompt = impactFromEnergy(STANDARD.whPerUnit);
	const rows = [
		{
			thing: "Boiling a litre of water",
			prompts: EQUIVALENTS.kettleLitreWh / STANDARD.whPerUnit,
		},
		{
			thing: "Charging a phone from empty",
			prompts: 1 / EQUIVALENTS.phoneChargesPerWh / STANDARD.whPerUnit,
		},
		{
			thing: "An hour of a 10 W LED bulb",
			prompts: 1 / EQUIVALENTS.ledBulbHoursPerWh / STANDARD.whPerUnit,
		},
		{
			thing: "Driving 1 km in a petrol car",
			prompts: 1 / EQUIVALENTS.carKmPerGCo2 / perPrompt.co2g,
			note: "matched on CO₂",
		},
	];

	return (
		<section className="page-wrap py-20">
			<h2 className="display max-w-[16ch] text-[clamp(36px,4.6vw,64px)]">
				The same energy, spent elsewhere
			</h2>
			<p className="mt-5 max-w-[30rem] text-lg">
				Everyday things, priced in standard chat prompts.
			</p>
			<dl className="m-0 mt-10 grid border-b-2 sm:grid-cols-2 lg:grid-cols-4 lg:border-b-0">
				{rows.map((r) => (
					<div
						key={r.thing}
						className="border-t-2 py-5 lg:border-l-2 lg:px-5 lg:first:border-l-0 lg:first:pl-0"
					>
						<dd className="numeral m-0 text-[56px]">≈ {roughly(r.prompts)}</dd>
						<dt className="mt-3">
							<span className="data block">prompts</span>
							<span className="font-bold">{r.thing}</span>
							{r.note && <span className="data block">{r.note}</span>}
						</dt>
					</div>
				))}
			</dl>
		</section>
	);
}

function Calculator() {
	const [perDay, setPerDay] = useState(20);
	const [kind, setKind] = useState<InteractionKind>("text-standard");
	const type = INTERACTION_TYPES[kind];
	const energyWh = type.whPerUnit * perDay * 365;

	return (
		<section id="estimate" className="border-t-2 py-20">
			<div className="page-wrap grid gap-14 lg:grid-cols-[1.2fr_0.8fr]">
				<div>
					<h2 className="display text-[clamp(36px,4.6vw,64px)]">
						A year of your prompts
					</h2>
					<div className="mt-9 grid gap-7">
						<label className="field">
							<span className="flex items-end justify-between">
								Interactions per day
								<span className="numeral text-5xl tracking-normal">
									{perDay}
								</span>
							</span>
							<input
								type="range"
								min={1}
								max={200}
								value={perDay}
								onChange={(e) => setPerDay(Number(e.target.value))}
							/>
						</label>
						<KindPicker
							name="calc-kind"
							legend="Typical interaction"
							value={kind}
							onChange={setKind}
						/>
					</div>
				</div>
				<div className="lg:pt-20">
					<Receipt
						className="mx-auto lg:sticky lg:top-24"
						item={`${perDay} × ${type.label.toLowerCase()} a day, for 365 days`}
						energyWh={energyWh}
						footnote={comparison(energyWh)}
					/>
				</div>
			</div>
		</section>
	);
}
