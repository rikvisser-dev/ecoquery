import { createFileRoute, Link } from "@tanstack/react-router";

import type { PixelIconName } from "#/components/pixel-icon";
import { PixelIcon } from "#/components/pixel-icon";
import { Receipt } from "#/components/receipt";
import { ShareBar } from "#/components/share-bar";
import {
	comparison,
	EQUIVALENTS,
	formatEnergy,
	INTERACTION_TYPES,
	impactFromEnergy,
	TRAINING,
	totalWhPerUnit,
} from "#/lib/impact";
import { seo } from "#/lib/site";

/**
 * Energy to answer one request. Comparisons use this: the training share is
 * a flat figure for text and unknown for images and video, so it would
 * distort them. Totals still include it.
 */
const wh = {
	short: INTERACTION_TYPES["text-short"].whPerUnit,
	standard: INTERACTION_TYPES["text-standard"].whPerUnit,
	reasoning: INTERACTION_TYPES["text-reasoning"].whPerUnit,
	image: INTERACTION_TYPES.image.whPerUnit,
	video: INTERACTION_TYPES.video.whPerUnit,
};
const times = (a: number, b: number) => Math.round(a / b).toLocaleString();

/** Example: move 10 prompts a day from a reasoning model to a standard one. */
const SWAPPED_PER_DAY = 10;
const savedWh = (wh.reasoning - wh.standard) * SWAPPED_PER_DAY * 365;
/** A year of 20 standard prompts a day, training share included. */
const yearOfChat = totalWhPerUnit("text-standard") * 20 * 365;

const TIPS: {
	icon: PixelIconName;
	factor: string;
	title: string;
	body: string;
}[] = [
	{
		icon: "video",
		factor: `${times(wh.video, wh.standard)}×`,
		title: "Generate video last, and once",
		body: `One generated clip uses about as much as ${times(wh.video, wh.standard)} standard chat prompts, or ${(wh.video * EQUIVALENTS.phoneChargesPerWh).toFixed(0)} phone charges. Plan the shot with text or stills first, then generate once.`,
	},
	{
		icon: "text-reasoning",
		factor: `${times(wh.reasoning, wh.standard)}×`,
		title: "Save reasoning models for hard problems",
		body: `"Thinking" modes, long documents and coding agents use about ${times(wh.reasoning, wh.standard)} times the energy of a standard prompt. Most everyday questions get the same answer without them.`,
	},
	{
		icon: "image",
		factor: `${times(wh.image, wh.standard)}×`,
		title: "Stop regenerating images out of habit",
		body: `Each image costs about ${times(wh.image, wh.standard)} standard prompts. Describe what you want precisely and ask for one, not four.`,
	},
	{
		icon: "text-short",
		factor: `${times(wh.standard, wh.short)}×`,
		title: "Use a small model for small jobs",
		body: `Rewording a sentence or answering a quick fact is work for a "mini" model, which takes about ${times(wh.standard, wh.short)} times less to answer than a frontier one. Each prompt still carries its ${TRAINING.whPerPrompt} Wh share of training, so the saving per prompt is smaller than that.`,
	},
	{
		icon: "text-standard",
		factor: "2×",
		title: "Ask once, well",
		body: "A vague prompt followed by a correction costs twice what one clear prompt does. Give the context, the format and the length you want up front.",
	},
];

const Reduce = () => {
	const km = impactFromEnergy(yearOfChat).co2g * EQUIVALENTS.carKmPerGCo2;

	return (
		<div className="page-wrap py-16">
			<header className="max-w-3xl pb-14">
				<h1 className="display mt-4 text-6xl sm:text-7xl">
					Five ways to use less, biggest saving first
				</h1>
				<p className="text-ink-soft mt-6 max-w-[38rem] text-[15px]">
					What you ask an AI to do matters far more than how often you ask.
					These are ordered by how much each one saves, using the same estimates
					as the rest of this site.
				</p>
				<ShareBar className="mt-8" page="reduce" />
			</header>

			<div className="grid gap-14 lg:grid-cols-[1.25fr_0.75fr]">
				<ol className="m-0 list-none border-b-2 p-0">
					{TIPS.map((tip) => (
						<li
							className="grid grid-cols-[36px_1fr] gap-x-5 gap-y-1 border-t-2 py-6 sm:grid-cols-[44px_7rem_1fr]"
							key={tip.title}
						>
							<PixelIcon className="max-w-full" name={tip.icon} size={44} />
							<span className="numeral hidden text-[50px] sm:block">
								{tip.factor}
							</span>
							<div>
								<h2 className="m-0 text-[15px] font-bold">{tip.title}</h2>
								<p className="text-ink-soft mt-2">{tip.body}</p>
							</div>
						</li>
					))}
				</ol>

				<aside>
					<div className="kicker mb-5">What one swap saves</div>
					<Receipt
						energyWh={savedWh}
						footnote={comparison(savedWh)}
						item={`Saved: ${SWAPPED_PER_DAY} prompts a day moved from a reasoning model to a standard one, for a year`}
						shared
					/>
				</aside>
			</div>

			<section className="mt-20 grid gap-x-10 gap-y-4 border-t-2 pt-10 lg:grid-cols-[18rem_1fr]">
				<h2 className="display m-0 text-4xl">Keep it in proportion</h2>
				<div className="max-w-[38rem] space-y-4">
					<p className="m-0">
						A year of 20 standard chat prompts a day comes to about{" "}
						<strong>{formatEnergy(yearOfChat)}</strong>, roughly the emissions
						of driving <strong>{km.toFixed(0)} km</strong> in a petrol car,
						counted at the upper end of published estimates. For most people,
						chat is a small part of their personal footprint; the reasoning,
						image and video figures above are where that changes.
					</p>
					<p className="text-ink-soft m-0">
						The large effects come from how AI is built and run at scale: where
						data centres are sited, what powers them, and how efficient the
						models are. Asking providers to publish real measurements does more
						than any single habit on this page.
					</p>
					<p className="m-0">
						<Link className="link" to="/methodology">
							How these numbers are estimated
						</Link>
					</p>
				</div>
			</section>
		</div>
	);
};

export const Route = createFileRoute("/reduce")({
	head: () => seo("reduce"),
	component: Reduce,
});
