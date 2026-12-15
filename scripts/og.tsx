/**
 * Draws the link-preview images for the public pages into public/og/.
 * Runs before every build (`npm run og`), so the figures on the cards always
 * match the ones on the site.
 *
 * Each card is a small copy of the home page hero: the wordmark, the ticker
 * tape, a Fraunces headline, and a printed receipt in front of a dithered
 * globe.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import type { ReactNode } from "react";
import satori from "satori";

import { DATASET, DATASET_COMPILED, SOURCE_COUNT } from "#/data";
import type { InteractionKind } from "#/lib/impact";
import {
	AVERAGE_QUERY,
	formatCo2,
	formatEnergy,
	formatWater,
	GRID_G_CO2_PER_KWH,
	INTERACTION_TYPES,
	impactFromEnergy,
} from "#/lib/impact";
import type { PageKey } from "#/lib/site";
import { OG_SIZE, PAGES, SITE_URL } from "#/lib/site";

const C = {
	paper: "#f1efe4",
	card: "#fbfaf3",
	ink: "#0e3b2e",
	inkSoft: "#45695c",
	highlight: "#c9e265",
	stamp: "#e4572e",
};

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) =>
	readFile(require.resolve(`@fontsource/${pkg}/files/${file}`));

const FONTS = [
	{
		name: "Fraunces",
		data: await font("fraunces", "fraunces-latin-600-normal.woff"),
		weight: 600 as const,
	},
	{
		name: "Bricolage",
		data: await font(
			"bricolage-grotesque",
			"bricolage-grotesque-latin-500-normal.woff"
		),
		weight: 500 as const,
	},
	{
		name: "Bricolage",
		data: await font(
			"bricolage-grotesque",
			"bricolage-grotesque-latin-800-normal.woff"
		),
		weight: 800 as const,
	},
	{
		name: "Martian Mono",
		data: await font("martian-mono", "martian-mono-latin-400-normal.woff"),
		weight: 400 as const,
	},
	{
		name: "Martian Mono",
		data: await font("martian-mono", "martian-mono-latin-700-normal.woff"),
		weight: 700 as const,
	},
];

const svgUrl = (svg: string) =>
	`url("data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}")`;
const svgSrc = (svg: string) =>
	`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** The site's 50% ordered dither, as an image satori can tile. */
const DITHER = svgUrl(
	`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" shape-rendering="crispEdges"><rect width="2" height="2" fill="${C.ink}"/><rect x="2" y="2" width="2" height="2" fill="${C.ink}"/></svg>`
);

/** The dotted leader between a receipt label and its value. */
const LEADER = svgUrl(
	`<svg xmlns="http://www.w3.org/2000/svg" width="6" height="2" shape-rendering="crispEdges"><rect width="2" height="2" fill="${C.ink}" fill-opacity="0.4"/></svg>`
);

/** The receipt's dashed rules (resvg cannot draw a translucent zero-height border). */
const DASH = svgUrl(
	`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="2" shape-rendering="crispEdges"><rect width="6" height="2" fill="${C.ink}" fill-opacity="0.55"/></svg>`
);

/** The torn edge at the foot of the slip, in the card colour. */
const ZIGZAG = svgUrl(
	`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><path d="M0 0h16l-8 8z" fill="${C.card}"/></svg>`
);

/** Bar pattern repeated from the site's `.barcode`. */
const BARCODE = svgUrl(
	`<svg xmlns="http://www.w3.org/2000/svg" width="14" height="10" shape-rendering="crispEdges" fill="${C.ink}"><rect width="2" height="10"/><rect x="5" width="1" height="10"/><rect x="9" width="3" height="10"/></svg>`
);

/** The tape's ▚ separator, which the mono subset lacks. */
const SEPARATOR = svgSrc(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" shape-rendering="crispEdges" fill="${C.ink}"><rect width="1" height="1"/><rect x="1" y="1" width="1" height="1"/></svg>`
);

/** Deterministic pseudo-random numbers, so builds produce identical images. */
function random(seed: number) {
	let s = seed;
	return () => {
		s = (s * 1_664_525 + 1_013_904_223) % 2 ** 32;
		return s / 2 ** 32;
	};
}

/**
 * A sphere lit from the upper left, shaded with a 4×4 Bayer dither like the
 * home page globe, with a few stray pixels around it.
 */
function globe(size: number, cells = 120) {
	const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
	const r = cells / 2 - 4;
	const c = cells / 2;
	const light = [-0.55, -0.6, 0.58];
	const rects: string[] = [];
	for (let y = 0; y < cells; y += 1) {
		for (let x = 0; x < cells; x += 1) {
			const dx = (x + 0.5 - c) / r;
			const dy = (y + 0.5 - c) / r;
			const d2 = dx * dx + dy * dy;
			if (d2 > 1) {
				continue;
			}
			const dz = Math.sqrt(1 - d2);
			const lit = Math.max(0, dx * light[0] + dy * light[1] + dz * light[2]);
			// Darkness 0..1; the lit side stays mostly paper.
			const dark = Math.min(1, 0.12 + (1 - lit) * 1.05);
			const threshold = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
			if (dark > threshold) {
				rects.push(`M${x} ${y}h1v1h-1z`);
			}
		}
	}
	const rand = random(7);
	for (let i = 0; i < 70; i += 1) {
		const a = rand() * Math.PI * 2;
		const dist = r + 2 + rand() * 9;
		const x = Math.round(c + Math.cos(a) * dist);
		const y = Math.round(c + Math.sin(a) * dist);
		if (x >= 0 && y >= 0 && x < cells && y < cells) {
			rects.push(`M${x} ${y}h1v1h-1z`);
		}
	}
	return svgSrc(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${cells} ${cells}" shape-rendering="crispEdges"><path d="${rects.join("")}" fill="${C.ink}"/></svg>`
	);
}
const GLOBE_SIZE = 400;
const GLOBE = globe(GLOBE_SIZE);

/** The bundled font subsets have no ≈ or subscript ₂. */
const plain = (text: string) => text.replaceAll("≈", "~").replaceAll("₂", "2");

interface Card {
	footnote: string;
	/** What the receipt is for. */
	item: string;
	kicker: string;
	/** Receipt rows: label, value. */
	rows: [string, string][];
	stamp: string;
	subtitle: string;
	/** Facts run along the ticker tape. */
	tape: [string, string][];
	/** Headline lines, broken by hand like the home page hero. */
	title: string[];
	/** Headline size in px; long titles need less. */
	titleSize: number;
}

const avg = impactFromEnergy(AVERAGE_QUERY.totalWh);
const short = INTERACTION_TYPES["text-short"].whPerUnit;
const reasoning = INTERACTION_TYPES["text-reasoning"].whPerUnit;
/** Published low to high energy for one use, e.g. "0.03-0.2 Wh". */
function range(kind: InteractionKind) {
	const { lowWh, highWh } = INTERACTION_TYPES[kind];
	return `${lowWh}-${highWh} Wh`;
}
const vendorCount = DATASET.filter((d) => d.source.type === "vendor").length;

const AVERAGE_TAPE: [string, string][] = [
	["Average query", `≈ ${formatEnergy(avg.energyWh)} with training`],
	["Carbon", `≈ ${formatCo2(avg.co2g)}`],
	["Water", `≈ ${formatWater(avg.waterMl)}`],
	["Data centres", "≈ 1.5% of world electricity"],
];

const CARDS: Record<PageKey, Card> = {
	home: {
		kicker: "The environmental cost of AI",
		title: ["What does", "a prompt cost", "the planet?"],
		titleSize: 84,
		subtitle: "Energy, carbon and water, with ranges and sources.",
		tape: AVERAGE_TAPE,
		item: "1 × average query, training share included",
		rows: [
			["Energy", formatEnergy(avg.energyWh)],
			["Carbon", formatCo2(avg.co2g)],
			["Water", formatWater(avg.waterMl)],
		],
		// The average is a company self-report with no published range, plus
		// the amortised training share the home page also counts.
		footnote: "OpenAI's count, plus training.",
		stamp: "Estimate",
	},
	data: {
		kicker: "Open dataset",
		title: ["The", "dataset"],
		titleSize: 112,
		subtitle:
			"Published figures on AI's energy, carbon and water, each with its source and what it leaves out.",
		tape: [
			["Figures", String(DATASET.length)],
			["Documents", String(SOURCE_COUNT)],
			["Compiled", DATASET_COMPILED],
			["Formats", "JSON · CSV"],
		],
		item: `Dataset, compiled ${DATASET_COMPILED}`,
		rows: [
			["Figures", String(DATASET.length)],
			["Documents", String(SOURCE_COUNT)],
			["Self-reported", String(vendorCount)],
		],
		footnote: "Download as JSON or CSV.",
		stamp: "Sourced",
	},
	methodology: {
		kicker: "Methodology",
		title: ["How the", "numbers", "are made"],
		titleSize: 92,
		subtitle: "Central estimates with the published low and high beside them.",
		tape: [
			["Ranges", "low to high, as published"],
			["Where sources disagree", "the higher figure"],
			["Grid", `${GRID_G_CO2_PER_KWH} g CO₂e/kWh`],
		],
		item: "Assumptions, energy per use",
		rows: [
			["Short", range("text-short")],
			["Reasoning", range("text-reasoning")],
			["Grid", `${GRID_G_CO2_PER_KWH} g/kWh`],
		],
		footnote: "Low to high, as published.",
		stamp: "Ranges",
	},
	reduce: {
		kicker: "Using less",
		title: ["Five ways", "to use less"],
		titleSize: 92,
		subtitle:
			"What you ask an AI to do matters far more than how often you ask.",
		tape: [
			["Short prompt", `≈ ${formatEnergy(short)}`],
			["Reasoning", `≈ ${formatEnergy(reasoning)}`],
			["Biggest saving", "first"],
		],
		item: "Energy per use, central estimate",
		rows: [
			["Short prompt", formatEnergy(short)],
			["Reasoning", formatEnergy(reasoning)],
			["Difference", `× ${Math.round(reasoning / short)}`],
		],
		footnote: "Ranges on the site.",
		stamp: "Estimate",
	},
};

function Rule() {
	return (
		<div
			style={{
				display: "flex",
				height: 2,
				margin: "12px 0",
				backgroundImage: DASH,
				backgroundRepeat: "repeat-x",
			}}
		/>
	);
}

function Receipt({ card }: { card: Card }): ReactNode {
	return (
		<div style={{ display: "flex", flexDirection: "column", width: 382 }}>
			{/* Printer slot */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					height: 20,
					margin: "0 -4px 0 -14px",
					padding: "0 12px",
					background: C.ink,
				}}
			>
				<div
					style={{
						display: "flex",
						flex: 1,
						height: 4,
						background: C.inkSoft,
					}}
				/>
			</div>
			{/* Slip, lifted up and left off its dithered shadow */}
			<div
				style={{
					display: "flex",
					margin: "10px 0 0 10px",
					backgroundImage: DITHER,
					backgroundRepeat: "repeat",
				}}
			>
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						width: 372,
						transform: "translate(-10px, -10px)",
					}}
				>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							width: 328, // satori sizes boxes content-box: 372 minus padding
							padding: "20px 22px 16px",
							background: C.card,
							fontFamily: "Martian Mono",
							fontSize: 15,
							color: C.ink,
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								fontSize: 12,
								letterSpacing: 2,
								textTransform: "uppercase",
							}}
						>
							<span>EcoQuery</span>
							<span>Impact receipt</span>
						</div>
						<Rule />
						<div
							style={{
								fontSize: 12,
								letterSpacing: 2,
								textTransform: "uppercase",
							}}
						>
							Item
						</div>
						<div
							style={{
								marginTop: 4,
								fontWeight: 700,
								lineHeight: 1.45,
							}}
						>
							{card.item}
						</div>
						<Rule />
						{card.rows.map(([label, value]) => (
							<div
								key={label}
								style={{
									display: "flex",
									alignItems: "center",
									gap: 10,
									margin: "5px 0",
								}}
							>
								<span>{label}</span>
								<div
									style={{
										display: "flex",
										flex: 1,
										height: 2,
										marginTop: 6,
										backgroundImage: LEADER,
										backgroundRepeat: "repeat-x",
									}}
								/>
								<span style={{ fontWeight: 700, fontSize: 24 }}>
									{plain(value)}
								</span>
							</div>
						))}
						<Rule />
						<div style={{ lineHeight: 1.45 }}>{card.footnote}</div>
						<div
							style={{
								display: "flex",
								position: "relative",
								height: 38,
								marginTop: 14,
								backgroundImage: BARCODE,
								backgroundRepeat: "repeat",
								backgroundSize: "14px 38px",
							}}
						>
							<div
								style={{
									display: "flex",
									position: "absolute",
									right: -6,
									top: 2,
									transform: "rotate(-12deg)",
									padding: "2px 10px",
									background: C.card,
									border: `3px solid ${C.stamp}`,
									color: C.stamp,
									fontWeight: 700,
									fontSize: 17,
									letterSpacing: 3,
									textTransform: "uppercase",
								}}
							>
								{card.stamp}
							</div>
						</div>
					</div>
					{/* Torn edge */}
					<div
						style={{
							display: "flex",
							height: 8,
							backgroundImage: ZIGZAG,
							backgroundRepeat: "repeat-x",
						}}
					/>
				</div>
			</div>
		</div>
	);
}

function Image({ card }: { card: Card }): ReactNode {
	const { host } = new URL(SITE_URL);
	// Repeated so the tape always runs off the right edge.
	const tape = [...card.tape, ...card.tape, ...card.tape];
	return (
		<div
			style={{
				width: "100%",
				height: "100%",
				display: "flex",
				flexDirection: "column",
				background: C.paper,
				color: C.ink,
				fontFamily: "Bricolage",
			}}
		>
			{/* Masthead */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					height: 78,
					padding: "0 56px",
				}}
			>
				<div style={{ display: "flex", alignItems: "flex-end", gap: 5 }}>
					<span style={{ fontWeight: 800, fontSize: 36, letterSpacing: -0.6 }}>
						EcoQuery
					</span>
					<div
						style={{
							display: "flex",
							width: 11,
							height: 11,
							marginBottom: 6,
							background: C.stamp,
							opacity: 0.6,
						}}
					/>
				</div>
				<div
					style={{
						display: "flex",
						gap: 28,
						fontFamily: "Martian Mono",
						fontSize: 16,
						letterSpacing: 1,
					}}
				>
					<span
						style={{
							paddingBottom: 3,
							borderBottom: `3px solid ${C.ink}`,
						}}
					>
						{card.kicker}
					</span>
					<span style={{ color: C.inkSoft }}>{host}</span>
				</div>
			</div>

			{/* Ticker tape */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					height: 44,
					whiteSpace: "nowrap",
					borderTop: `3px solid ${C.ink}`,
					borderBottom: `3px solid ${C.ink}`,
					background: C.highlight,
					fontFamily: "Martian Mono",
					fontSize: 15,
					letterSpacing: 1.5,
					textTransform: "uppercase",
				}}
			>
				{tape.map(([label, text], i) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: the tape repeats its items
						key={i}
						style={{ display: "flex", flexShrink: 0, marginLeft: 24 }}
					>
						<span style={{ fontWeight: 700, marginRight: 10 }}>{label}</span>
						<span>{plain(text)}</span>
						<img
							alt=""
							height={12}
							src={SEPARATOR}
							style={{ marginLeft: 24, alignSelf: "center" }}
							width={12}
						/>
					</div>
				))}
			</div>

			{/* Body */}
			<div
				style={{
					display: "flex",
					flex: 1,
					position: "relative",
					padding: "0 56px",
				}}
			>
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						justifyContent: "center",
						width: 640,
						paddingBottom: 12,
					}}
				>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							fontFamily: "Fraunces",
							fontWeight: 600,
							fontSize: card.titleSize,
							lineHeight: 0.98,
							letterSpacing: -card.titleSize * 0.025,
						}}
					>
						{card.title.map((line) => (
							<span key={line}>{line}</span>
						))}
					</div>
					<div
						style={{
							marginTop: 26,
							maxWidth: 560,
							fontSize: 27,
							fontWeight: 500,
							lineHeight: 1.3,
							color: C.inkSoft,
						}}
					>
						{card.subtitle}
					</div>
				</div>

				{/* Globe behind the printer */}
				<img
					alt=""
					height={GLOBE_SIZE}
					src={GLOBE}
					style={{ position: "absolute", right: -40, top: 66 }}
					width={GLOBE_SIZE}
				/>
				<div
					style={{
						display: "flex",
						position: "absolute",
						right: 150,
						top: 30,
					}}
				>
					<Receipt card={card} />
				</div>
			</div>
		</div>
	);
}

const outDir = new URL("../public/og/", import.meta.url);
await mkdir(outDir, { recursive: true });

const renderCard = async (key: PageKey) => {
	const svg = await satori(<Image card={CARDS[key]} />, {
		...OG_SIZE,
		fonts: FONTS,
	});
	const png = new Resvg(svg, {
		fitTo: { mode: "width", value: OG_SIZE.width },
	})
		.render()
		.asPng();
	const file = new URL(`${PAGES[key].og}.png`, outDir);
	await writeFile(file, png);
	console.log(`og: ${file.pathname.split("/public")[1]} (${png.length} bytes)`);
};

await Promise.all((Object.keys(CARDS) as PageKey[]).map(renderCard));
