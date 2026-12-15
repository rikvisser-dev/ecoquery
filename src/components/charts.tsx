/**
 * Single-series charts. One hue (magnitude), square bars, a recessive grid,
 * hover/focus tooltips, and a visually hidden table for screen readers.
 */
import { useCallback, useState } from "react";

import type { PixelIconName } from "#/components/pixel-icon";
import { PixelIcon } from "#/components/pixel-icon";

interface Datum {
	/** Formatted value for tooltips and labels */
	display: string;
	label: string;
	value: number;
}

interface Column extends Datum {
	/** Still being counted, like the current month: drawn dithered. */
	partial?: boolean;
	/** Short label for the axis, such as "Mar". Defaults to `label`. */
	tick?: string;
}

/** A level to measure the columns against, such as a monthly budget. */
interface Reference {
	label: string;
	value: number;
}

/** Axis labels that fit side by side: about 12 on a wide screen, 6 on a phone. */
const LABELS_WIDE = 12;
const LABELS_NARROW = 6;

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

/**
 * Which axis labels to show, counted back from the newest column so the
 * latest one always has its label: "hidden" everywhere, "wide" on wider
 * screens only, or "all".
 */
const labelShown = (
	index: number,
	count: number
): "all" | "wide" | "hidden" => {
	const fromEnd = count - 1 - index;
	if (fromEnd % Math.ceil(count / LABELS_WIDE) !== 0) {
		return "hidden";
	}
	return fromEnd % Math.ceil(count / LABELS_NARROW) === 0 ? "all" : "wide";
};

const LABEL_CLASS = {
	all: "",
	wide: "max-sm:invisible",
	hidden: "invisible",
} as const;

const barClass = (column: Column, over: boolean): string => {
	if (column.partial) {
		return "col-bar-partial";
	}
	return over ? "bg-stamp" : "bg-ink";
};

export function ColumnChart({
	data,
	title,
	formatTick,
	height = 240,
	reference,
	partialLabel = "So far",
}: {
	data: Column[];
	title: string;
	formatTick: (value: number) => string;
	height?: number;
	reference?: Reference;
	/** Legend text for dithered (partial) columns. */
	partialLabel?: string;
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

	const max = niceCeil(
		Math.max(...data.map((d) => d.value), reference?.value ?? 0)
	);
	// A partial column isn't finished, so it can't be over yet.
	const isOver = (d: Column) =>
		reference !== undefined && !d.partial && d.value > reference.value;
	const anyPartial = data.some((d) => d.partial);
	const anyOver = data.some(isOver);

	return (
		<figure className="m-0">
			<figcaption className="sr-only">{title}</figcaption>
			<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
				<div
					aria-hidden
					className="text-ink-soft relative w-12 font-mono text-[10px] whitespace-nowrap sm:w-16"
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
								aria-label={`${d.label}: ${d.display}${d.partial ? " so far" : ""}${isOver(d) ? `, over ${reference?.label.toLowerCase()}` : ""}`}
								className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center border-0 bg-transparent p-0 outline-none"
								data-index={i}
								key={d.label}
								onBlur={hideTip}
								onFocus={showTip}
								onMouseEnter={showTip}
								onMouseLeave={hideTip}
								type="button"
							>
								<div
									className={`col-bar ${barClass(d, isOver(d))} w-full max-w-9 transition-opacity`}
									style={{
										height: `${d.value > 0 ? Math.max((d.value / max) * 100, 1) : 0}%`,
										opacity: hover === null || hover === i ? 1 : 0.35,
										animationDelay: `${i * 14}ms`,
									}}
								/>
								{hover === i && (
									<div
										className={`chart-tip bottom-full mb-2 ${
											i < data.length / 2 ? "left-0" : "right-0"
										}`}
									>
										<div className="font-bold">{d.display}</div>
										<div className="opacity-70">
											{d.label}
											{d.partial ? ` · ${partialLabel.toLowerCase()}` : ""}
										</div>
									</div>
								)}
							</button>
						))}
					</div>
					{reference ? (
						<div
							aria-hidden
							className="chart-ref"
							style={{ bottom: `${(reference.value / max) * 100}%` }}
						>
							<span>{reference.label}</span>
						</div>
					) : null}
				</div>
				<div />
				<div
					aria-hidden
					className="text-ink-soft mt-2 flex gap-[2px] font-mono text-[10px]"
				>
					{data.map((d, i) => (
						<div className="relative h-4 min-w-0 flex-1" key={d.label}>
							<span
								className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap ${LABEL_CLASS[labelShown(i, data.length)]}`}
							>
								{d.tick ?? d.label}
							</span>
						</div>
					))}
				</div>
			</div>
			{anyPartial || anyOver ? (
				<div
					aria-hidden
					className="caption text-ink-soft mt-4 flex flex-wrap gap-x-6 gap-y-2"
				>
					{anyPartial ? (
						<span className="flex items-center gap-2">
							<span className="col-bar-partial size-3" />
							{partialLabel}
						</span>
					) : null}
					{anyOver && reference ? (
						<span className="flex items-center gap-2">
							<span className="bg-stamp size-3" />
							Over {reference.label.toLowerCase()}
						</span>
					) : null}
				</div>
			) : null}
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

/**
 * The figures as a table for screen readers. The wrapper is what hides it: a
 * table sizes itself to its content, so `sr-only` on the table alone left a
 * wide invisible box that made the page scroll sideways on phones.
 */
function DataTable({ data, title }: { data: Datum[]; title: string }) {
	return (
		<div className="sr-only">
			<table>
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
		</div>
	);
}

/** A row of headline figures in one panel, split by hairlines. */
export function StatStrip({
	items,
}: {
	items: {
		label: string;
		value: React.ReactNode;
		hint?: React.ReactNode;
		/** Shown in place of the label's square, as on the receipt. */
		icon?: PixelIconName;
	}[];
}) {
	return (
		<div className="panel divide-ink grid divide-y-2 sm:grid-cols-3 sm:divide-x-2 sm:divide-y-0">
			{items.map((s, i) => (
				<div
					className={`p-5 sm:p-6 ${i === 0 ? "bg-highlight" : ""}`}
					key={s.label}
				>
					<div
						className={`kicker ${s.icon ? "flex items-center gap-2.5 before:hidden" : ""}`}
					>
						{s.icon ? <PixelIcon name={s.icon} /> : null}
						{s.label}
					</div>
					<div className="numeral mt-4 text-5xl sm:mt-5 lg:text-6xl">
						{s.value}
					</div>
					{s.hint ? (
						<div className="text-ink-soft mt-2 text-xs">{s.hint}</div>
					) : null}
				</div>
			))}
		</div>
	);
}
