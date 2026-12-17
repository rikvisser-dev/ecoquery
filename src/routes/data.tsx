import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { Checkbox } from "#/components/checkbox";
import type { SelectOption } from "#/components/select";
import { Select } from "#/components/select";
import { ShareBar } from "#/components/share-bar";
import { DATASET, DATASET_COMPILED, SOURCE_COUNT } from "#/data";
import type { Datum, SourceType, Topic } from "#/data/schema";
import { formatAlso, formatValue, SOURCE_TYPES, TOPICS } from "#/data/schema";
import { track } from "#/lib/analytics";
import {
	DATASET_LICENSE,
	datasetStructuredData,
	jsonLd,
	OPERATOR,
	seo,
} from "#/lib/site";

const TOPIC_KEYS = Object.keys(TOPICS) as Topic[];

const SourceBadge = ({ type }: { type: SourceType }) => {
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
};

const Record = ({ d }: { d: Datum }) => (
	<li className="border-t-2">
		<details className="group">
			<summary className="grid cursor-pointer list-none grid-cols-1 gap-x-6 gap-y-1 py-4 wrap-anywhere marker:hidden sm:grid-cols-[1fr_auto] [&::-webkit-details-marker]:hidden">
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
							className="link"
							href={d.source.url}
							rel="noreferrer"
							target="_blank"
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
					{Boolean(d.caveats) && (
						<div>
							<dt className="caption">Limits and criticism</dt>
							<dd className="m-0">{d.caveats}</dd>
						</div>
					)}
					{Boolean(d.yearOfData) && (
						<div className="data">Figure describes {d.yearOfData}</div>
					)}
				</dl>
			</div>
		</details>
	</li>
);

const DataPage = () => {
	const [topic, setTopic] = useState<Topic | "all">("all");
	const [hideVendor, setHideVendor] = useState(false);

	const shown = useMemo(
		() =>
			DATASET.filter(
				(d) =>
					(topic === "all" || d.topic === topic) &&
					!(hideVendor && d.source.type === "vendor")
			),
		[topic, hideVendor]
	);

	const bySource = useMemo(() => {
		const counts = new Map<SourceType, number>();
		for (const d of DATASET) {
			counts.set(d.source.type, (counts.get(d.source.type) ?? 0) + 1);
		}
		const sorted = [...counts];
		sorted.sort((a, b) => b[1] - a[1]);
		return sorted;
	}, []);
	const topicsPresent = TOPIC_KEYS.filter((t) =>
		DATASET.some((d) => d.topic === t)
	);
	const topicOptions: SelectOption<Topic | "all">[] = [
		{ label: "All topics", value: "all" },
		...topicsPresent.map((t) => ({ label: TOPICS[t], value: t })),
	];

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
					<p className="text-ink-soft mt-4 max-w-[38rem]">
						Figures are not averaged or reconciled. Where sources disagree, both
						are here. Numbers a company reports about itself are marked, because
						nobody outside can check them.{" "}
						<Link className="link text-ink" to="/methodology">
							How the site uses these
						</Link>
					</p>
					<p className="text-ink-soft mt-4 max-w-[38rem]">
						Know a source that&apos;s missing, or a figure that&apos;s wrong?{" "}
						<Link
							className="link text-ink"
							search={{ topic: "data" }}
							to="/contact"
						>
							Tell us
						</Link>
					</p>
					<div className="mt-7 flex flex-wrap items-center gap-3">
						<a
							className="btn-secondary"
							href="/data.json"
							onClick={() => track("dataset_downloaded", { format: "json" })}
						>
							Download JSON
						</a>
						<a
							className="btn-secondary"
							href="/data.csv"
							onClick={() => track("dataset_downloaded", { format: "csv" })}
						>
							Download CSV
						</a>
						<span className="data">
							Compiled {DATASET_COMPILED} by {OPERATOR.name} ·{" "}
							<Link className="link" hash="the-dataset" to="/terms">
								{DATASET_LICENSE.name}
							</Link>
						</span>
					</div>
					<ShareBar className="mt-6" page="data" />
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

			<div className="bg-paper sticky top-[calc(var(--header-height)_-_2px)] z-10 flex flex-wrap items-end gap-x-8 gap-y-3 border-y-2 py-3">
				<Select
					className="w-64"
					label="Topic"
					onChange={setTopic}
					options={topicOptions}
					value={topic}
				/>
				<Checkbox
					checked={hideVendor}
					className="data pb-2.5"
					onChange={setHideVendor}
				>
					Hide company self-reports
				</Checkbox>
				<span className="data ml-auto pb-2.5">
					{shown.length} of {DATASET.length} figures
				</span>
			</div>

			{(topic === "all" ? topicsPresent : [topic]).map((t) => {
				const rows = shown.filter((d) => d.topic === t);
				if (rows.length === 0) {
					return null;
				}
				return (
					<section className="pt-12" key={t}>
						<h2 className="display text-4xl">{TOPICS[t]}</h2>
						<ul className="m-0 mt-5 list-none border-b-2 p-0">
							{rows.map((d) => (
								<Record d={d} key={d.id} />
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
};

export const Route = createFileRoute("/data")({
	head: () => ({
		...seo("data"),
		scripts: [
			jsonLd(
				datasetStructuredData({
					compiled: DATASET_COMPILED,
					documents: SOURCE_COUNT,
					records: DATASET.length,
				})
			),
		],
	}),
	component: DataPage,
});
