/**
 * Single-series charts. One hue (magnitude), thin bars with rounded data-ends,
 * recessive grid, hover/focus tooltips, and a visually hidden table for
 * screen readers.
 */
import { useCallback, useState } from "react";

interface Datum {
	/** Formatted value for tooltips and labels */
	display: string;
	label: string;
	value: number;
}

/** Rounds up to 1, 2 or 5 times a power of ten. */
function niceCeil(v: number) {
	if (v <= 0) {
		return 1;
	}
	const pow = 10 ** Math.floor(Math.log10(v));
	const n = v / pow;
	const step = [1, 2, 5].find((s) => n <= s) ?? 10;
	return step * pow;
}

export function ColumnChart({
	data,
	title,
	formatTick,
	height = 240,
}: {
	data: Datum[];
	title: string;
	formatTick: (value: number) => string;
	height?: number;
}) {
	const [hover, setHover] = useState<number | null>(null);
	// Each column carries its index in data-index, so one handler serves them all.
	const showTip = useCallback((e: React.SyntheticEvent<HTMLButtonElement>) => {
		setHover(Number(e.currentTarget.dataset.index));
	}, []);
	const hideTip = useCallback(() => setHover(null), []);

	if (data.length === 0) {
		return <p className="text-ink-soft text-xs">No data yet.</p>;
	}

	const max = niceCeil(Math.max(...data.map((d) => d.value)));
	const labelEvery = Math.ceil(data.length / 12);

	return (
		<figure className="m-0">
			<figcaption className="sr-only">{title}</figcaption>
			<div className="grid grid-cols-[auto_1fr] gap-x-3">
				<div
					aria-hidden
					className="text-ink-soft relative w-16 font-mono text-[10px] whitespace-nowrap"
					style={{ height }}
				>
					<span className="absolute top-0 right-0 -translate-y-1/2">
						{formatTick(max)}
					</span>
					<span className="absolute top-1/2 right-0 -translate-y-1/2">
						{formatTick(max / 2)}
					</span>
					<span className="absolute right-0 bottom-0 translate-y-1/2">0</span>
				</div>
				<div className="relative border-b-2" style={{ height }}>
					<div className="absolute inset-x-0 top-0 border-t border-dashed" />
					<div className="absolute inset-x-0 top-1/2 border-t border-dashed" />
					<div className="absolute inset-0 flex items-end gap-[2px]">
						{data.map((d, i) => (
							<button
								aria-label={`${d.label}: ${d.display}`}
								className="relative flex h-full flex-1 cursor-default items-end justify-center border-0 bg-transparent p-0 outline-none"
								data-index={i}
								key={d.label}
								onBlur={hideTip}
								onFocus={showTip}
								onMouseEnter={showTip}
								onMouseLeave={hideTip}
								type="button"
							>
								<div
									className="col-bar bg-ink w-full max-w-9 transition-opacity"
									style={{
										height: `${d.value > 0 ? Math.max((d.value / max) * 100, 1) : 0}%`,
										opacity: hover === null || hover === i ? 1 : 0.35,
										animationDelay: `${i * 14}ms`,
									}}
								/>
								{hover === i && (
									<div
										className={`bg-ink text-paper pointer-events-none absolute bottom-full z-10 mb-2 px-2.5 py-1.5 text-left text-xs whitespace-nowrap shadow-lg ${
											i < data.length / 2 ? "left-0" : "right-0"
										}`}
									>
										<div className="font-bold">{d.display}</div>
										<div className="opacity-70">{d.label}</div>
									</div>
								)}
							</button>
						))}
					</div>
				</div>
				<div />
				<div
					aria-hidden
					className="text-ink-soft mt-2 flex gap-[2px] font-mono text-[10px]"
				>
					{data.map((d, i) => (
						<div
							className="flex-1 overflow-visible text-center whitespace-nowrap"
							key={d.label}
						>
							{i % labelEvery === 0 ? d.label : ""}
						</div>
					))}
				</div>
			</div>
			<DataTable data={data} title={title} />
		</figure>
	);
}

export function BarList({ data, title }: { data: Datum[]; title: string }) {
	const max = Math.max(...data.map((d) => d.value), 0) || 1;
	return (
		<figure className="m-0">
			<figcaption className="sr-only">{title}</figcaption>
			<ul className="m-0 list-none space-y-4 p-0">
				{data.map((d) => (
					<li key={d.label} title={`${d.label}: ${d.display}`}>
						<div className="mb-1.5 flex items-baseline justify-between gap-4 text-xs">
							<span>{d.label}</span>
							<span className="font-mono text-xs tabular-nums">
								{d.display}
							</span>
						</div>
						<div className="dither-25 h-2.5">
							<div
								className="row-bar bg-ink h-full"
								style={{ width: `${Math.max((d.value / max) * 100, 0.5)}%` }}
							/>
						</div>
					</li>
				))}
			</ul>
			<DataTable data={data} title={title} />
		</figure>
	);
}

function DataTable({ data, title }: { data: Datum[]; title: string }) {
	return (
		<table className="sr-only">
			<caption>{title}</caption>
			<tbody>
				{data.map((d) => (
					<tr key={d.label}>
						<th scope="row">{d.label}</th>
						<td>{d.display}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

/** A row of headline figures in one panel, split by hairlines. */
export function StatStrip({
	items,
}: {
	items: { label: string; value: React.ReactNode; hint?: string }[];
}) {
	return (
		<div className="panel divide-ink grid divide-y-2 sm:grid-cols-3 sm:divide-x-2 sm:divide-y-0">
			{items.map((s, i) => (
				<div className={`p-6 ${i === 0 ? "bg-highlight" : ""}`} key={s.label}>
					<div className="kicker">{s.label}</div>
					<div className="numeral mt-5 text-6xl">{s.value}</div>
					{s.hint ? (
						<div className="text-ink-soft mt-2 text-xs">{s.hint}</div>
					) : null}
				</div>
			))}
		</div>
	);
}
