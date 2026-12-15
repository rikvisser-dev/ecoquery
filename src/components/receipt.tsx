import { useEffect, useRef, useState } from "react";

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

/**
 * An itemised "bill" for some AI usage, fed out of a thermal printer.
 *
 * Numbers ease to new values as props change. Changing `printKey` tears the
 * slip off and prints a fresh one.
 */
export function Receipt({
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
}) {
	const [shown, setShown] = useState<Content>({ item, energyWh, footnote });
	const [tearing, setTearing] = useState(false);
	const [copy, setCopy] = useState(0);
	const lastKey = useRef(printKey);

	useEffect(() => {
		const next = { item, energyWh, footnote };
		if (lastKey.current === printKey) {
			setShown(next);
			return;
		}
		lastKey.current = printKey;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setShown(next);
			return;
		}
		setTearing(true);
		const timer = setTimeout(() => {
			setShown(next);
			setTearing(false);
			setCopy((n) => n + 1);
		}, 300);
		return () => clearTimeout(timer);
	}, [item, energyWh, footnote, printKey]);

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
}
