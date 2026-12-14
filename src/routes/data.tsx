import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { DATASET, DATASET_COMPILED, SOURCE_COUNT } from "#/data";
import {
	type Datum,
	formatAlso,
	formatValue,
	SOURCE_TYPES,
	type SourceType,
	TOPICS,
	type Topic,
} from "#/data/schema";

export const Route = createFileRoute("/data")({
	head: () => ({
		meta: [
			{ title: "The dataset · EcoQuery" },
			{
				name: "description",
				content:
					"Published figures on the energy, carbon and water cost of AI, each with its source, exact wording and what it leaves out.",
			},
		],
	}),
	component: DataPage,
});

const TOPIC_KEYS = Object.keys(TOPICS) as Topic[];

function SourceBadge({ type }: { type: SourceType }) {
	const vendor = type === "vendor";
	return (
		<span
			className={`caption inline-block border-2 px-1.5 py-0.5 whitespace-nowrap ${
				vendor ? "border-stamp text-stamp" : ""
			}`}
		>
			{SOURCE_TYPES[type]}
		</span>
	);
}

function Record({ d }: { d: Datum }) {
	return (
		<li className="border-t-2">
			<details className="group">
				<summary className="grid wrap-anywhere cursor-pointer list-none grid-cols-1 gap-x-6 gap-y-1 py-4 marker:hidden sm:grid-cols-[1fr_auto] [&::-webkit-details-marker]:hidden">
					<span>
						<span className="font-bold">{d.metric}</span>
						<span className="text-ink-soft"> · {d.subject}</span>
						<span className="mt-1.5 flex flex-wrap items-center gap-2">
							<SourceBadge type={d.source.type} />
							<span className="data">
								{d.source.publisher}, {d.source.published.slice(0, 4)}
								{!d.verified && " · not checked at source"}
							</span>
						</span>
					</span>
					<span className="numeral self-start text-3xl sm:text-right">
						{formatValue(d)}
						{formatAlso(d) && (
							<span className="data block font-normal tracking-normal">
								also given: {formatAlso(d)}
							</span>
						)}
						<span className="data ml-2 font-normal tracking-normal group-open:hidden">
							+
						</span>
						<span className="data ml-2 hidden font-normal tracking-normal group-open:inline">
							−
						</span>
					</span>
				</summary>
				<div className="grid gap-5 pb-6 wrap-anywhere lg:grid-cols-[1fr_1fr]">
					<blockquote className="m-0 border-l-4 pl-4">
						<p className="m-0">“{d.quote}”</p>
						<footer className="data mt-2">
							<a
								href={d.source.url}
								target="_blank"
								rel="noreferrer"
								className="link"
							>
								{d.source.title}
							</a>
						</footer>
					</blockquote>
					<dl className="m-0 grid gap-3 text-sm">
						<div>
							<dt className="caption">What it counts</dt>
							<dd className="m-0">{d.boundary}</dd>
						</div>
						{d.caveats && (
							<div>
								<dt className="caption">Limits and criticism</dt>
								<dd className="m-0">{d.caveats}</dd>
							</div>
						)}
						{d.yearOfData && (
							<div className="data">Figure describes {d.yearOfData}</div>
						)}
					</dl>
				</div>
			</details>
		</li>
	);
}

function DataPage() {
	const [topic, setTopic] = useState<Topic | "all">("all");
	const [hideVendor, setHideVendor] = useState(false);

	const shown = useMemo(
		() =>
			DATASET.filter(
				(d) =>
					(topic === "all" || d.topic === topic) &&
					!(hideVendor && d.source.type === "vendor"),
			),
		[topic, hideVendor],
	);

	const bySource = useMemo(() => {
		const counts = new Map<SourceType, number>();
		for (const d of DATASET) {
			counts.set(d.source.type, (counts.get(d.source.type) ?? 0) + 1);
		}
		return [...counts].sort((a, b) => b[1] - a[1]);
	}, []);
	const topicsPresent = TOPIC_KEYS.filter((t) =>
		DATASET.some((d) => d.topic === t),
	);

	return (
		<div className="page-wrap py-16">
			<header className="grid gap-10 pb-12 lg:grid-cols-[1.2fr_0.8fr]">
				<div>
					<h1 className="display text-6xl sm:text-7xl">The dataset</h1>
					<p className="mt-6 max-w-[38rem] text-lg">
						{DATASET.length} published figures from {SOURCE_COUNT} documents on
						what AI costs in energy, carbon and water. Each one keeps the
						sentence it came from, what the source counted, and what it left
						out.
					</p>
					<p className="mt-4 max-w-[38rem] text-ink-soft">
						Figures are not averaged or reconciled. Where sources disagree, both
						are here. Numbers a company reports about itself are marked, because
						nobody outside can check them.{" "}
						<Link to="/methodology" className="link text-ink">
							How the site uses these
						</Link>
					</p>
					<div className="mt-7 flex flex-wrap items-center gap-3">
						<a href="/data.json" className="btn-secondary">
							Download JSON
						</a>
						<a href="/data.csv" className="btn-secondary">
							Download CSV
						</a>
						<span className="data">Compiled {DATASET_COMPILED}</span>
					</div>
				</div>

				<aside className="panel self-start p-6">
					<h2 className="caption m-0 mb-4">Who the figures come from</h2>
					<ul className="m-0 list-none space-y-2.5 p-0">
						{bySource.map(([type, n]) => (
							<li key={type}>
								<div className="flex justify-between gap-4 text-sm">
									<span>{SOURCE_TYPES[type]}</span>
									<span className="data">{n}</span>
								</div>
								<div className="dither-25 mt-1 h-2">
									<div
										className={`h-full ${type === "vendor" ? "bg-stamp" : "bg-ink"}`}
										style={{ width: `${(n / DATASET.length) * 100}%` }}
									/>
								</div>
							</li>
						))}
					</ul>
				</aside>
			</header>

			<div className="sticky top-[4.4rem] z-10 flex flex-wrap items-end gap-x-8 gap-y-3 border-y-2 bg-paper py-3">
				<label className="field w-64">
					Topic
					<select
						value={topic}
						onChange={(e) => setTopic(e.target.value as Topic | "all")}
					>
						<option value="all">All topics</option>
						{topicsPresent.map((t) => (
							<option key={t} value={t}>
								{TOPICS[t]}
							</option>
						))}
					</select>
				</label>
				<label className="data flex cursor-pointer items-center gap-2 pb-2.5">
					<input
						type="checkbox"
						checked={hideVendor}
						onChange={(e) => setHideVendor(e.target.checked)}
						className="size-4 accent-ink"
					/>
					Hide company self-reports
				</label>
				<span className="data ml-auto pb-2.5">
					{shown.length} of {DATASET.length} figures
				</span>
			</div>

			{(topic === "all" ? topicsPresent : [topic]).map((t) => {
				const rows = shown.filter((d) => d.topic === t);
				if (rows.length === 0) return null;
				return (
					<section key={t} className="pt-12">
						<h2 className="display text-4xl">{TOPICS[t]}</h2>
						<ul className="m-0 mt-5 list-none border-b-2 p-0">
							{rows.map((d) => (
								<Record key={d.id} d={d} />
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
}
