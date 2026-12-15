/**
 * Draws the link-preview images for the public pages into public/og/.
 * Runs before every build (`npm run og`), so the figures on the cards always
 * match the ones on the site.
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
	wash: "#f2a65a",
	stamp: "#e4572e",
};

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) =>
	readFile(require.resolve(`@fontsource/${pkg}/files/${file}`));

const FONTS = [
	{
		name: "Climate Crisis",
		data: await font("climate-crisis", "climate-crisis-latin-400-normal.woff"),
		weight: 400 as const,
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
];

/** The site's 50% ordered dither, as an image satori can tile. */
function dither(color: string, cell = 3) {
	const s = cell * 2;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" shape-rendering="crispEdges"><rect width="${cell}" height="${cell}" fill="${color}"/><rect x="${cell}" y="${cell}" width="${cell}" height="${cell}" fill="${color}"/></svg>`;
	return `url("data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}")`;
}

const LOGO = `data:image/svg+xml;base64,${Buffer.from(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" fill="#0e3b2e"/><path d="M3 3h7v2H5v2h4v2H5v2h5v2H3z" fill="#c9e265"/><rect x="11" y="11" width="2" height="2" fill="#e4572e"/></svg>'
).toString("base64")}`;

/** The bundled font subsets have no ≈ or subscript ₂. */
const plain = (text: string) => text.replaceAll("≈", "~").replaceAll("₂", "2");

interface Card {
	footnote: string;
	kicker: string;
	receiptHead: string;
	/** Receipt rows: label, value. */
	rows: [string, string][];
	subtitle: string;
	title: string;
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

const CARDS: Record<PageKey, Card> = {
	home: {
		kicker: "The environmental cost of AI",
		title: "What does a prompt cost the planet?",
		titleSize: 68,
		subtitle: "Energy, carbon and water, with ranges and sources.",
		receiptHead: "1 × average query",
		rows: [
			["Energy", `≈ ${formatEnergy(avg.energyWh)}`],
			["Carbon", `≈ ${formatCo2(avg.co2g)}`],
			["Water", `≈ ${formatWater(avg.waterMl)}`],
		],
		// The average is a company self-report with no published range, plus
		// the amortised training share the home page also counts.
		footnote: "OpenAI's count + training share",
	},
	data: {
		kicker: "Open dataset",
		title: "The dataset",
		titleSize: 84,
		subtitle:
			"Published figures on AI's energy, carbon and water, each with its source and what it leaves out.",
		receiptHead: `Compiled ${DATASET_COMPILED}`,
		rows: [
			["Figures", String(DATASET.length)],
			["Documents", String(SOURCE_COUNT)],
			["Self-reported", String(vendorCount)],
		],
		footnote: "Download as JSON or CSV",
	},
	methodology: {
		kicker: "Methodology",
		title: "How the numbers are made",
		titleSize: 68,
		subtitle:
			"Central estimates with the published low and high beside them, and the sources they rest on.",
		receiptHead: "Assumptions",
		rows: [
			["Short prompt", range("text-short")],
			["Reasoning", range("text-reasoning")],
			["Grid", `${GRID_G_CO2_PER_KWH} g/kWh`],
		],
		footnote: "Energy: low to high, as published",
	},
	reduce: {
		kicker: "Using less",
		title: "Five ways to use less",
		titleSize: 72,
		subtitle:
			"What you ask an AI to do matters far more than how often you ask.",
		receiptHead: "Energy per use",
		rows: [
			["Short prompt", formatEnergy(short)],
			["Reasoning", formatEnergy(reasoning)],
			["Difference", `× ${Math.round(reasoning / short)}`],
		],
		footnote: "Central estimates · ranges on site",
	},
};

function Image({ card }: { card: Card }): ReactNode {
	const { host } = new URL(SITE_URL);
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
			{/* Top bar */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					height: 76,
					padding: "0 56px",
					background: C.ink,
					color: C.paper,
					fontFamily: "Martian Mono",
					fontSize: 20,
					letterSpacing: 3,
					textTransform: "uppercase",
				}}
			>
				<div style={{ display: "flex", alignItems: "center", gap: 18 }}>
					<img
						alt=""
						height={36}
						src={LOGO}
						style={{ border: `2px solid ${C.highlight}` }}
						width={36}
					/>
					<span style={{ color: C.highlight }}>EcoQuery</span>
					<span style={{ opacity: 0.6 }}>/</span>
					<span>{card.kicker}</span>
				</div>
				<span>{host}</span>
			</div>

			{/* Body */}
			<div
				style={{
					display: "flex",
					flex: 1,
					padding: "44px 56px 0",
					gap: 48,
				}}
			>
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						flex: 1,
						justifyContent: "center",
					}}
				>
					<div
						style={{
							fontFamily: "Climate Crisis",
							fontSize: card.titleSize,
							lineHeight: 1.02,
						}}
					>
						{card.title}
					</div>
					<div
						style={{
							marginTop: 28,
							fontSize: 30,
							fontWeight: 500,
							lineHeight: 1.3,
							color: C.inkSoft,
						}}
					>
						{card.subtitle}
					</div>
				</div>

				{/* Receipt */}
				<div
					style={{
						display: "flex",
						alignSelf: "center",
						marginTop: 12,
						backgroundImage: dither(C.ink),
						backgroundRepeat: "repeat",
					}}
				>
					{/* Offset up and left of its dithered shadow, like the site's buttons */}
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							width: 360,
							transform: "translate(-12px, -12px)",
							padding: "22px 26px",
							background: C.card,
							border: `3px solid ${C.ink}`,
							fontFamily: "Martian Mono",
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								fontSize: 14,
								letterSpacing: 2,
								textTransform: "uppercase",
								color: C.inkSoft,
							}}
						>
							<span>Receipt</span>
							<span>EcoQuery</span>
						</div>
						<div
							style={{
								display: "flex",
								marginTop: 14,
								paddingBottom: 14,
								borderBottom: `2px dashed ${C.ink}`,
								fontSize: 18,
							}}
						>
							{card.receiptHead}
						</div>
						{card.rows.map(([label, value]) => (
							<div
								key={label}
								style={{
									display: "flex",
									justifyContent: "space-between",
									alignItems: "baseline",
									padding: "12px 0",
									borderBottom: `1px solid ${C.ink}`,
									fontSize: 18,
								}}
							>
								<span>{label}</span>
								<span
									style={{
										fontFamily: "Bricolage",
										fontWeight: 800,
										fontSize: 30,
									}}
								>
									{plain(value)}
								</span>
							</div>
						))}
						<div
							style={{
								display: "flex",
								marginTop: 14,
								fontSize: 13,
								letterSpacing: 1.5,
								textTransform: "uppercase",
								color: C.stamp,
							}}
						>
							{card.footnote}
						</div>
					</div>
				</div>
			</div>

			{/* Dithered ground */}
			<div
				style={{
					display: "flex",
					height: 56,
					marginTop: 40,
					borderTop: `3px solid ${C.ink}`,
					backgroundColor: C.highlight,
					backgroundImage: dither(C.ink),
					backgroundRepeat: "repeat",
				}}
			/>
		</div>
	);
}

const outDir = new URL("../public/og/", import.meta.url);
await mkdir(outDir, { recursive: true });

for (const key of Object.keys(CARDS) as PageKey[]) {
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
}
