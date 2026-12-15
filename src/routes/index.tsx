import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { Globe, HillsScene, PlantScene } from "#/components/dither-scene";
import { KindPicker } from "#/components/kind-picker";
import { PixelIcon } from "#/components/pixel-icon";
import { Receipt } from "#/components/receipt";
import { Reveal } from "#/components/reveal";
import { ShareBar } from "#/components/share-bar";
import { Slider } from "#/components/slider";
import type { InteractionKind } from "#/lib/impact";
import {
	AVERAGE_QUERY,
	comparison,
	EQUIVALENTS,
	EXCLUDED,
	formatCo2,
	formatEnergy,
	formatWater,
	INTERACTION_TYPES,
	impactFromEnergy,
	TRAINING,
	totalWhPerUnit,
} from "#/lib/impact";
import { SITE_STRUCTURED_DATA, seo } from "#/lib/site";

// Cuts a publisher name before its first bracket, comma or slash.
const PUBLISHER_SEPARATOR = /[(,/]/u;

/**
 * The page shows how many figures the dataset has and who published the
 * sources behind EXCLUDED, but the dataset is a 250 KB module. Read here, it
 * reaches a server-rendered page as these few values, and the browser
 * downloads it only when someone comes here from another page.
 */
const loadDatasetFacts = async () => {
	const { DATASET, record } = await import("#/data");
	const sources: Record<string, { url: string; name: string; year: string }> =
		{};
	for (const { basis } of EXCLUDED) {
		const { source } = record(basis);
		sources[basis] = {
			url: source.url,
			name: source.publisher.split(PUBLISHER_SEPARATOR)[0].trim(),
			year: source.published.slice(0, 4),
		};
	}
	return { figures: DATASET.length, sources };
};

const STANDARD = INTERACTION_TYPES["text-standard"];
/** A standard prompt with its training share, the figure the site counts. */
const STANDARD_WH = totalWhPerUnit("text-standard");
/**
 * A heavy user's day, for the year receipt. Illustrative, not a measured
 * average: the average ChatGPT user sends about 3.7 messages a day (about
 * 18 billion a week from 700 million weekly users, mid-2025, from OpenAI's
 * "How People Use ChatGPT" paper), but use per person keeps growing and
 * Pew (February 2026) finds 12% of US adults use a chatbot several times a
 * day and 4% almost constantly.
 */
const PER_DAY = 50;
/** The average user's daily messages, quoted next to the heavy-user figure. */
const AVERAGE_USER_PER_DAY = 3.7;

/**
 * The receipt sizes on offer. The default is the average query, not the
 * short one: averages are what usage adds up to. `weight` is the weight of
 * the Fraunces headline: the bigger the bill, the heavier it is set.
 */
const MODES = {
	short: {
		button: "A short question",
		item: `1 × ${STANDARD.label.toLowerCase()}, training share included`,
		energyWh: STANDARD_WH,
		weight: 300,
	},
	average: {
		button: "Average query",
		item: "1 × average ChatGPT or Codex query (OpenAI, July 2026), training share included",
		energyWh: AVERAGE_QUERY.totalWh,
		weight: 600,
	},
	year: {
		button: "A heavy user's year",
		item: `${PER_DAY} average queries a day, for 365 days: a heavy user (the average user sends about ${Math.round(AVERAGE_USER_PER_DAY)})`,
		energyWh: AVERAGE_QUERY.totalWh * PER_DAY * 365,
		weight: 900,
	},
} as const;

type Mode = keyof typeof MODES;

/** Rounds to two significant figures, for "about 370 prompts". */
const roughly = (n: number): string => {
	const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
	return (Math.round(n / magnitude) * magnitude).toLocaleString();
};

const Home = () => {
	const { session } = Route.useRouteContext();
	const figures = Route.useLoaderData({ select: (d) => d.figures });
	const [mode, setMode] = useState<Mode>("average");
	// Each button carries its mode in data-mode, so one handler serves them all.
	const onMode = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
		setMode(e.currentTarget.dataset.mode as Mode);
	}, []);
	const current = MODES[mode];

	return (
		<>
			<Tape />

			<section className="page-wrap grid items-start gap-8 py-16 lg:grid-cols-[1.1fr_0.9fr]">
				<div>
					<h1
						className="headline text-[clamp(40px,6vw,84px)]"
						style={{ "--weight": current.weight } as React.CSSProperties}
					>
						<span className="block">What does</span>
						<span className="block">a prompt</span>
						<span className="block">cost the</span>
						<span className="block">planet?</span>
					</h1>
					<p className="mt-8 max-w-[34rem] text-lg">
						The average ChatGPT query uses {AVERAGE_QUERY.whPerUnit} Wh to
						answer, by OpenAI&apos;s own count, and {TRAINING.whPerPrompt} Wh
						more as its share of training the model. The figure usually quoted,
						about 0.3 Wh, is a company&apos;s median for one short question, and
						leaves both out. Where published figures disagree, this site uses
						the higher ones and shows the range.{" "}
						<Link className="link" to="/data">
							All {figures} figures
						</Link>
					</p>
					<div className="caption mt-9 mb-2.5">Print a receipt for</div>
					<fieldset aria-label="Receipt amount" className="seg">
						{(Object.keys(MODES) as Mode[]).map((m) => (
							<button
								aria-pressed={mode === m}
								data-mode={m}
								key={m}
								onClick={onMode}
								type="button"
							>
								{MODES[m].button}
							</button>
						))}
					</fieldset>
				</div>
				<div className="stage">
					<Globe className="stage-globe" />
					<div aria-hidden className="stage-hint">
						↺ drag to spin
					</div>
					<Receipt
						energyWh={current.energyWh}
						footnote={comparison(current.energyWh)}
						item={current.item}
						printKey={mode}
						shared
					/>
				</div>
			</section>

			<Scale />

			<div className="bg-wash border-y-2">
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

			<section className="bg-wash border-t-2">
				<div className="page-wrap grid items-end gap-8 pt-20 pb-12 lg:grid-cols-[1.2fr_0.8fr]">
					<div>
						<h2 className="display text-[clamp(40px,5.4vw,76px)]">
							Count your own
						</h2>
						<p className="mt-5 max-w-[34rem] text-lg">
							Let your AI agents log their own use, import your ChatGPT or
							Claude history with the ecoquery CLI, or log usage by hand.
							Exports are read on your own computer and only the counts are
							stored.
						</p>
					</div>
					<div className="lg:justify-self-end">
						<Link
							className="btn-primary mr-2 mb-2 !px-6 !py-3.5 !text-[13px]"
							to={session ? "/dashboard" : "/signup"}
						>
							{session ? "Open my footprint" : "Create an account"}
						</Link>
					</div>
				</div>
				<HillsScene />
			</section>
		</>
	);
};

const Tape = () => {
	const per = impactFromEnergy(AVERAGE_QUERY.totalWh);
	const items = [
		["Average query", `≈ ${formatEnergy(per.energyWh)} with training`],
		["A standard prompt", `≈ ${formatEnergy(STANDARD_WH)}`],
		["Carbon", `≈ ${formatCo2(per.co2g)} per average query`],
		["Water", `≈ ${formatWater(per.waterMl)} per average query`],
		["Data centres", "≈ 1.5% of world electricity"],
		["×2", "by 2030, up to ×4 by 2035"],
		["", "Estimates, not measurements"],
	];
	// Repeated so the strip can loop seamlessly at -50%.
	const strip = [0, 1, 2, 3].flatMap((copy) =>
		items.map(([label, text]) => ({ key: `${copy}-${text}`, label, text }))
	);
	return (
		<div aria-hidden className="tape">
			<div>
				{strip.map((s) => (
					<span key={s.key}>
						{Boolean(s.label) && <b>{s.label} </b>}
						{s.text}
						<span className="!mr-0 !ml-9">▚</span>
					</span>
				))}
			</div>
		</div>
	);
};

/** How interaction types compare, as multiples of a short text prompt. */
// Answering only: the training share is a flat figure for text and unknown
// for images and video, so adding it would distort the comparison.
const per = (kind: InteractionKind) => INTERACTION_TYPES[kind].whPerUnit;

const Scale = () => {
	const types = Object.entries(INTERACTION_TYPES) as [
		InteractionKind,
		(typeof INTERACTION_TYPES)[InteractionKind],
	][];
	const base = per("text-short");
	const max = Math.max(...types.map(([kind]) => per(kind)));

	return (
		<section className="border-t-2 py-20">
			<Reveal className="page-wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr]">
				<div>
					<h2 className="display text-[clamp(36px,4.6vw,64px)]">
						One video clip costs {Math.round(max / base).toLocaleString()} short
						prompts
					</h2>
					<p className="mt-6 max-w-[30rem] text-lg">
						Energy to answer one request, as multiples of a short text prompt.
						What you ask for matters far more than how often you ask. Text
						prompts also carry {TRAINING.whPerPrompt} Wh each for training,
						counted in every total on this site.
					</p>
				</div>

				<ol className="m-0 list-none border-b-2 p-0">
					{types.map(([kind, t], i) => (
						<li
							className="scale-row grid grid-cols-[36px_5rem_1fr] items-center gap-4 border-t-2 py-4 sm:grid-cols-[44px_8.5rem_1fr]"
							key={kind}
							style={{ "--i": i } as React.CSSProperties}
						>
							<PixelIcon className="max-w-full" name={kind} size={44} />
							<span className="numeral text-4xl sm:text-[52px]">
								{Math.round(per(kind) / base).toLocaleString()}×
							</span>
							<div className="min-w-0">
								<div className="flex flex-wrap items-baseline justify-between gap-x-4 font-bold">
									{t.label}
									<span className="data font-normal whitespace-nowrap">
										{formatEnergy(per(kind))} / {t.unit}
									</span>
								</div>
								<div className="scale-bar dither-25 mt-2 h-3.5">
									<div
										style={
											{
												"--w": `${Math.max((per(kind) / max) * 100, 0.6)}%`,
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
};

const SQUARES = Array.from({ length: 200 }, (_, n) => n);

/** Data centres' share of world electricity, as 3 squares in 200. */
const Share = () => (
	<section className="bg-highlight mt-16 border-y-2 py-20">
		<Reveal className="page-wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr]">
			<div>
				<div className="headline text-[clamp(72px,10vw,144px)] leading-[0.9]">
					≈1.5%
				</div>
				<p className="mt-8 max-w-[30rem] text-lg">
					of the world&apos;s electricity went to data centres in 2024, about
					415 TWh. That is 3 of these 200 squares. The IEA&apos;s central case
					roughly doubles that by 2030, to around 945 TWh, and its
					fastest-growth case reaches 1,700 TWh by 2035. Emissions from that
					electricity are projected to rise from 180 to 300 million tonnes a
					year even in the central case.
				</p>
				<p className="mt-4 max-w-[30rem]">
					Two things move the carbon and water behind a prompt more than
					anything else: the grid the data centre runs on, and where its cooling
					water comes from. A coal-heavy grid emits several times more per
					prompt than a hydro or solar one, and about 30% of data-centre
					electricity still comes from coal. In the US, data centres draw on
					grids 48% dirtier than the national average.
				</p>
				<p className="mt-4 max-w-[30rem]">
					The world average hides where it lands. Data centres used 23% of
					Ireland&apos;s metered electricity in 2025, and 4.4% of the United
					States&apos; in 2023, projected to reach 6.7 to 12% by 2028.
				</p>
				<p className="caption mt-6">
					Sources: IEA, Ireland CSO, US Department of Energy, Guidi et al. ·{" "}
					<Link className="link" to="/data">
						The dataset
					</Link>
				</p>
			</div>
			<div
				aria-label="200 squares, 3 of them filled"
				className="grid200 grid grid-cols-[repeat(20,1fr)] gap-1 self-center"
				// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- squares drawn in CSS; the role reads them as one labelled picture, not 200 empty spans
				role="img"
			>
				{SQUARES.map((n) => (
					<span
						className={n < 3 ? "on" : undefined}
						key={n}
						style={{ "--n": n } as React.CSSProperties}
					/>
				))}
			</div>
		</Reveal>
	</section>
);

/** What the per-prompt figures do not cover, each with its source. */
const LeftOut = () => {
	const sources = Route.useLoaderData({ select: (d) => d.sources });
	return (
		<section className="page-wrap pt-20">
			<h2 className="display max-w-[18ch] text-[clamp(36px,4.6vw,64px)]">
				What these numbers leave out
			</h2>
			<p className="mt-5 max-w-[34rem] text-lg">
				The figures here cover answering a request and a share of training the
				model. The rest of the footprint still sits outside them.
			</p>
			<ul className="m-0 mt-10 grid list-none gap-x-10 p-0 md:grid-cols-2">
				{EXCLUDED.map((x) => {
					const source = sources[x.basis];
					return (
						<li className="border-t-2 py-6" key={x.title}>
							<div className="numeral text-[52px]">{x.figure}</div>
							<h3 className="m-0 mt-4 font-bold">{x.title}</h3>
							<p className="mt-1 max-w-[30rem]">{x.text}</p>
							<a
								className="caption link mt-3 inline-block"
								href={source.url}
								rel="noreferrer"
								target="_blank"
							>
								{source.name}, {source.year}
							</a>
						</li>
					);
				})}
			</ul>
		</section>
	);
};

/** Everyday things, priced in standard chat prompts. */
const Elsewhere = () => {
	const perPrompt = impactFromEnergy(STANDARD_WH);
	const rows = [
		{
			thing: "Boiling a litre of water",
			prompts: EQUIVALENTS.kettleLitreWh / STANDARD_WH,
		},
		{
			thing: "Charging a phone from empty",
			prompts: 1 / EQUIVALENTS.phoneChargesPerWh / STANDARD_WH,
		},
		{
			thing: "An hour of a 10 W LED bulb",
			prompts: 1 / EQUIVALENTS.ledBulbHoursPerWh / STANDARD_WH,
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
				Everyday things, priced in standard chat prompts with their share of
				training.
			</p>
			<dl className="m-0 mt-10 grid border-b-2 sm:grid-cols-2 lg:grid-cols-4 lg:border-b-0">
				{rows.map((r) => (
					<div
						className="border-t-2 py-5 lg:border-l-2 lg:px-5 lg:first:border-l-0 lg:first:pl-0"
						key={r.thing}
					>
						<dd className="numeral m-0 text-[56px]">≈ {roughly(r.prompts)}</dd>
						<dt className="mt-3">
							<span className="data block">prompts</span>
							<span className="font-bold">{r.thing}</span>
							{Boolean(r.note) && <span className="data block">{r.note}</span>}
						</dt>
					</div>
				))}
			</dl>
		</section>
	);
};

/** Top of the homepage calculator's interactions-per-day slider */
const MAX_PER_DAY = 200;

const Calculator = () => {
	const [perDay, setPerDay] = useState(20);
	const onPerDay = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) =>
			setPerDay(Number(e.currentTarget.value)),
		[]
	);
	const [kind, setKind] = useState<InteractionKind>("text-standard");
	const type = INTERACTION_TYPES[kind];
	const energyWh = totalWhPerUnit(kind) * perDay * 365;

	return (
		<section className="border-t-2 py-20" id="estimate">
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
							<Slider
								max={MAX_PER_DAY}
								min={1}
								onChange={onPerDay}
								value={perDay}
							/>
						</label>
						<KindPicker
							legend="Typical interaction"
							name="calc-kind"
							onChange={setKind}
							value={kind}
						/>
					</div>
				</div>
				<div className="lg:pt-20">
					<Receipt
						className="mx-auto lg:sticky lg:top-24"
						energyWh={energyWh}
						footnote={comparison(energyWh)}
						item={`${perDay} × ${type.label.toLowerCase()} a day, for 365 days`}
					/>
				</div>
			</div>
		</section>
	);
};

export const Route = createFileRoute("/")({
	head: () => ({
		...seo("home"),
		scripts: [
			{
				type: "application/ld+json",
				children: JSON.stringify(SITE_STRUCTURED_DATA),
			},
		],
	}),
	loader: loadDatasetFacts,
	component: Home,
});
