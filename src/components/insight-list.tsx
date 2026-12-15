import { PixelIcon } from "#/components/pixel-icon";
import { formatEnergy, formatKgCo2, impactFromEnergy } from "#/lib/impact";
import type { Insight } from "#/lib/insights";

const TONE_LABEL = {
	warning: "Heads up",
	saving: "Saves",
	info: "Worth knowing",
} as const;

const toneHeading = (insight: Insight, gPerKwh: number): string => {
	if (insight.savingWh === undefined) {
		return TONE_LABEL[insight.tone];
	}
	const co2 = impactFromEnergy(insight.savingWh, gPerKwh).co2g;
	return `Saves ${formatEnergy(insight.savingWh)} · ${formatKgCo2(co2)} a month`;
};

/** Personal insights, as a ruled list like the tips on /reduce. */
export function InsightList({
	insights,
	gPerKwh,
}: {
	insights: Insight[];
	gPerKwh: number;
}) {
	return (
		<ol className="m-0 list-none border-b-2 p-0">
			{insights.map((insight) => (
				<li
					className="grid grid-cols-[32px_1fr] gap-x-5 border-t-2 py-5"
					key={insight.id}
				>
					<PixelIcon className="max-w-full" name={insight.icon} size={32} />
					<div>
						<div
							className={`text-[10.5px] tracking-[0.14em] uppercase ${insight.tone === "warning" ? "text-stamp font-bold" : "text-ink-soft"}`}
						>
							{toneHeading(insight, gPerKwh)}
						</div>
						<h3 className="mt-1 mb-0 text-[15px] font-bold">{insight.title}</h3>
						<p className="text-ink-soft mt-1.5 mb-0 max-w-[44rem]">
							{insight.body}
						</p>
					</div>
				</li>
			))}
		</ol>
	);
}
