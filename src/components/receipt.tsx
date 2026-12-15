import { useEffect, useEffectEvent, useState } from "react";

import { useTween } from "#/components/count-up";
import { PixelIcon } from "#/components/pixel-icon";
import {
	formatCo2,
	formatEnergy,
	formatWater,
	impactFromEnergy,
} from "#/lib/impact";

interface Content {
	energyWh: number;
	footnote: string;
	item: string;
}

interface Slip extends Content {
	printKey: string;
	tearing: boolean;
}

/**
 * An itemised "bill" for some AI usage, fed out of a thermal printer.
 *
 * Numbers ease to new values as props change. Changing `printKey` tears the
 * slip off and prints a fresh one.
 */
export const Receipt = ({
	item,
	energyWh,
	footnote,
	printKey = "",
	gPerKwh,
	shared = false,
	className = "",
}: Content & {
	printKey?: string;
	gPerKwh?: number;
	/** Lets this receipt travel between pages during a view transition. Use on one receipt per page. */
	shared?: boolean;
	className?: string;
}) => {
	// The slip on screen. While it tears off it keeps its old content.
	const [shown, setShown] = useState<Slip>({
		item,
		energyWh,
		footnote,
		printKey,
		tearing: false,
	});
	const [copy, setCopy] = useState(0);

	// Follows the props during render, as React advises for state that
	// depends on them, so a new print never flashes its content early.
	if (shown.printKey !== printKey) {
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		setShown(
			still
				? { item, energyWh, footnote, printKey, tearing: false }
				: { ...shown, printKey, tearing: true }
		);
	} else if (
		!shown.tearing &&
		(shown.item !== item ||
			shown.energyWh !== energyWh ||
			shown.footnote !== footnote)
	) {
		setShown({ item, energyWh, footnote, printKey, tearing: false });
	}

	// Prints whatever the props are once the tear finishes.
	const printNext = useEffectEvent(() => {
		setShown({ item, energyWh, footnote, printKey, tearing: false });
		setCopy((n) => n + 1);
	});
	useEffect(() => {
		if (!shown.tearing) {
			return;
		}
		const timer = setTimeout(printNext, 300);
		return () => clearTimeout(timer);
	}, [shown.tearing]);
	const { tearing } = shown;

	const impact = impactFromEnergy(useTween(shown.energyWh), gPerKwh);

	return (
		<div className={`printer ${shared ? "shared-receipt" : ""} ${className}`}>
			<div className="printer-slot">
				<i key={copy} />
			</div>
			<div className="printer-feed">
				<div className={`slip ${tearing ? "tear" : ""}`} key={copy}>
					<div className="slip-shadow zig" />
					<div aria-live="polite" className="receipt zig">
						<div className="receipt-label flex justify-between">
							<span>EcoQuery</span>
							<span>Impact receipt</span>
						</div>
						<hr />
						<div className="receipt-label">Item</div>
						<div className="min-h-[3.2em] font-bold">{shown.item}</div>
						<hr />
						<div className="receipt-row">
							<PixelIcon name="bolt" />
							<span>Energy</span>
							<i />
							<b>{formatEnergy(impact.energyWh)}</b>
						</div>
						<div className="receipt-row">
							<PixelIcon name="cloud" />
							<span>Carbon</span>
							<i />
							<b>{formatCo2(impact.co2g).replace(" CO₂e", "")}</b>
							<small>CO₂e</small>
						</div>
						<div className="receipt-row">
							<PixelIcon name="drop" />
							<span>Water</span>
							<i />
							<b>{formatWater(impact.waterMl)}</b>
						</div>
						<hr />
						<p className="m-0 min-h-[3.2em]">{shown.footnote}</p>
						<div aria-hidden className="barcode" />
						<div aria-hidden className="stamp">
							ESTIMATE
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
