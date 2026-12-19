import type { SearchSchemaInput } from "@tanstack/react-router";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	useCallback,
	useDeferredValue,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { Checkbox } from "#/components/checkbox";
import { GitHubMark } from "#/components/github-button";
import { PixelIcon } from "#/components/pixel-icon";
import type { SelectOption } from "#/components/select";
import { Select } from "#/components/select";
import { ShareBar } from "#/components/share-bar";
import { DATASET, DATASET_COMPILED, SOURCE_COUNT } from "#/data";
import type { Datum, SourceType, Topic } from "#/data/schema";
import { formatAlso, formatValue, SOURCE_TYPES, TOPICS } from "#/data/schema";
import { track } from "#/lib/analytics";
import {
	countBySource,
	countByTopic,
	filterIgnoringTopic,
} from "#/lib/dataset-filter";
import { queryParam, textParam } from "#/lib/search-params";
import {
	DATASET_LICENSE,
	SOURCE_REPO,
	datasetStructuredData,
	jsonLd,
	OPERATOR,
	seo,
} from "#/lib/site";

/** The page's choices in its address, so a filtered view can be shared */
interface DataSearch {
	/** What was typed in the search box */
	q?: string;
	selfReports?: "hidden";
	topic?: string;
}

const TOPIC_KEYS = Object.keys(TOPICS) as Topic[];
const TOPICS_PRESENT = TOPIC_KEYS.filter((t) =>
	DATASET.some((d) => d.topic === t)
);
const BY_SOURCE = countBySource(DATASET);
const SELF_REPORTS = DATASET.filter((d) => d.source.type === "vendor").length;
const INDEPENDENT_SHARE = Math.round(
	((DATASET.length - SELF_REPORTS) / DATASET.length) * 100
);
const CHECKED_SHARE = Math.round(
	(DATASET.filter((d) => d.verified).length / DATASET.length) * 100
);

const HEADLINE_STATS = [
	{ label: "published figures", value: String(DATASET.length) },
	{ label: "source documents", value: String(SOURCE_COUNT) },
	{ label: "from independent sources", value: `${INDEPENDENT_SHARE}%` },
	{ label: "read at the source", value: `${CHECKED_SHARE}%` },
] as const;

const figures = (n: number) => `${n} ${n === 1 ? "figure" : "figures"}`;

/** Who published a record. Only company self-reports get the loud stamp. */
const SourceLabel = ({ type }: { type: SourceType }) =>
	type === "vendor" ? (
		<span className="caption border-stamp text-stamp inline-block border-2 px-1.5 py-0.5 whitespace-nowrap">
			{SOURCE_TYPES[type]}
		</span>
	) : (
		<span className="caption whitespace-nowrap">{SOURCE_TYPES[type]}</span>
	);

const Record = ({ d }: { d: Datum }) => {
	const also = formatAlso(d);
	return (
		<li className="border-t-2 first:border-t-0">
			<details className="group">
				<summary className="hover:bg-card group-open:bg-card grid cursor-pointer list-none grid-cols-[1fr_auto] items-start gap-x-4 gap-y-3 px-1 py-4 wrap-anywhere marker:hidden sm:grid-cols-[1fr_auto_auto] sm:gap-x-6 sm:px-3 [&::-webkit-details-marker]:hidden">
					<span>
						<span className="block">
							<span className="font-bold">{d.metric}</span>
							<span className="text-ink-soft"> · {d.subject}</span>
						</span>
						<span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
							<SourceLabel type={d.source.type} />
							<span className="data">
								{d.source.publisher}, {d.source.published.slice(0, 4)}
							</span>
							{!d.verified && (
								<span className="data text-ink-soft">
									· not checked at source
								</span>
							)}
						</span>
					</span>
					<span className="col-start-1 sm:col-start-2 sm:row-start-1 sm:text-right">
						<span className="numeral block text-3xl">{formatValue(d)}</span>
						{also && (
							<span className="data text-ink-soft mt-1 block">
								also given: {also}
							</span>
						)}
					</span>
					<span
						aria-hidden
						className="col-start-2 row-start-1 grid size-7 place-items-center border-2 sm:col-start-3"
					>
						<PixelIcon
							className="transition-transform group-open:rotate-180"
							name="chevron-down"
							size={12}
						/>
					</span>
				</summary>
				<div className="bg-card grid gap-6 px-1 pt-2 pb-6 wrap-anywhere sm:px-3 lg:grid-cols-[3fr_2fr]">
					<figure className="m-0">
						<blockquote className="m-0 border-l-4 pl-4 text-lg leading-relaxed">
							“{d.quote}”
						</blockquote>
						<figcaption className="data mt-3 pl-5">
							<a
								className="link"
								href={d.source.url}
								rel="noopener noreferrer"
								target="_blank"
							>
								{d.source.title}
							</a>
							<span className="text-ink-soft">
								{" "}
								· {d.source.publisher}, {d.source.published}
							</span>
						</figcaption>
					</figure>
					<dl className="m-0 grid content-start gap-4 text-sm">
						<div>
							<dt className="caption mb-1">What it counts</dt>
							<dd className="m-0">{d.boundary}</dd>
						</div>
						{Boolean(d.caveats) && (
							<div>
								<dt className="caption mb-1">Limits and criticism</dt>
								<dd className="m-0">{d.caveats}</dd>
							</div>
						)}
						<div className="data text-ink-soft flex flex-wrap gap-x-4">
							{Boolean(d.yearOfData) && (
								<span>Figure describes {d.yearOfData}</span>
							)}
							<span>
								Record <code>{d.id}</code>
							</span>
						</div>
					</dl>
				</div>
			</details>
		</li>
	);
};

const SourcePanel = () => (
	<aside className="panel self-start p-5 sm:p-6">
		<h2 className="caption m-0">Who the figures come from</h2>
		<div className="mt-4 flex h-3 border-2" role="presentation">
			<div
				className="bg-ink h-full"
				style={{ width: `${100 - (SELF_REPORTS / DATASET.length) * 100}%` }}
			/>
			<div className="bg-stamp h-full flex-1" />
		</div>
		<p className="data mt-2 mb-0 flex justify-between gap-4">
			<span>{DATASET.length - SELF_REPORTS} independent</span>
			<span className="text-stamp">{SELF_REPORTS} self-reported</span>
		</p>
		<ul className="m-0 mt-5 grid list-none gap-2 border-t-2 p-0 pt-4">
			{BY_SOURCE.map(([type, n]) => (
				<li
					className="grid grid-cols-[1fr_4.5rem_2rem] items-center gap-3 text-sm"
					key={type}
				>
					<span>{SOURCE_TYPES[type]}</span>
					<span className="dither-25 h-2">
						<span
							className={`block h-full ${type === "vendor" ? "bg-stamp" : "bg-ink"}`}
							style={{ width: `${(n / BY_SOURCE[0][1]) * 100}%` }}
						/>
					</span>
					<span className="data text-right">{n}</span>
				</li>
			))}
		</ul>
	</aside>
);

const TopicList = ({
	counts,
	onChange,
	topic,
	total,
}: {
	counts: Map<Topic, number>;
	onChange: (topic: Topic | "all") => void;
	topic: Topic | "all";
	total: number;
}) => (
	<nav
		aria-label="Topics"
		className="hidden lg:sticky lg:top-[calc(var(--header-height)_+_1.25rem)] lg:block lg:self-start"
	>
		<p className="caption m-0 mb-3">Topics</p>
		<ul className="topic-list">
			{(["all", ...TOPICS_PRESENT] as const).map((t) => {
				const n = t === "all" ? total : (counts.get(t) ?? 0);
				return (
					<li key={t}>
						<button
							aria-pressed={t === topic}
							disabled={n === 0 && t !== topic}
							onClick={() => onChange(t)}
							type="button"
						>
							<span>{t === "all" ? "All topics" : TOPICS[t]}</span>
							<span className="data">{n}</span>
						</button>
					</li>
				);
			})}
		</ul>
	</nav>
);

/** How long typing pauses before the search goes into the address */
const QUERY_DELAY_MS = 300;

const isTopic = (value: string | undefined): value is Topic =>
	value !== undefined && Object.hasOwn(TOPICS, value);

/** Leaves empty and default choices out of the address */
const orUndefined = (text: string): string | undefined =>
	text.trim() === "" ? undefined : text.trim();

const DataPage = () => {
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const topic: Topic | "all" = isTopic(search.topic) ? search.topic : "all";
	const hideVendor = search.selfReports === "hidden";
	const [query, setQuery] = useState(search.q ?? "");
	const deferredQuery = useDeferredValue(query);
	const resultsRef = useRef<HTMLDivElement>(null);

	// Replaces the address without a new history entry, a scroll to the top or
	// the page-change wipe: the visitor is still on the same page.
	const writeSearch = useCallback(
		(next: Partial<DataSearch>) =>
			navigate({
				replace: true,
				resetScroll: false,
				search: (prev) => ({ ...prev, ...next }),
				viewTransition: false,
			}),
		[navigate]
	);

	// The search box answers each key at once; the address follows once
	// typing pauses.
	const addressQuery = search.q;
	useEffect(() => {
		const q = orUndefined(query);
		if (q === orUndefined(addressQuery ?? "")) {
			return;
		}
		const timer = setTimeout(() => writeSearch({ q }), QUERY_DELAY_MS);
		return () => clearTimeout(timer);
	}, [query, addressQuery, writeSearch]);

	const matching = useMemo(
		() => filterIgnoringTopic(DATASET, { hideVendor, query: deferredQuery }),
		[hideVendor, deferredQuery]
	);
	const counts = useMemo(() => countByTopic(matching), [matching]);
	const shown =
		topic === "all" ? matching : matching.filter((d) => d.topic === topic);
	const filtered = topic !== "all" || hideVendor || query.trim() !== "";

	const topicOptions: SelectOption<Topic | "all">[] = [
		{ hint: String(matching.length), label: "All topics", value: "all" },
		...TOPICS_PRESENT.map((t) => ({
			hint: String(counts.get(t) ?? 0),
			label: TOPICS[t],
			value: t,
		})),
	];

	/** Back to the top of the list when it has scrolled away */
	const showFromTop = () => {
		const top = resultsRef.current?.getBoundingClientRect().top;
		if (top !== undefined && top < 0) {
			resultsRef.current?.scrollIntoView();
		}
	};
	const chooseTopic = async (t: Topic | "all") => {
		showFromTop();
		await writeSearch({ topic: t === "all" ? undefined : t });
	};
	const chooseHideVendor = async (hide: boolean) => {
		await writeSearch({ selfReports: hide ? "hidden" : undefined });
	};
	const clearFilters = async () => {
		setQuery("");
		showFromTop();
		await writeSearch({
			q: undefined,
			selfReports: undefined,
			topic: undefined,
		});
	};

	return (
		<div className="page-wrap py-12 sm:py-16">
			<header className="grid gap-10 pb-12 lg:grid-cols-[1.3fr_0.7fr] lg:gap-14">
				<div>
					<p className="kicker m-0 mb-5">Open data · {DATASET_LICENSE.name}</p>
					<h1 className="display text-6xl sm:text-7xl">The dataset</h1>
					<p className="mt-6 max-w-[38rem] text-lg">
						Published figures on what AI costs in energy, carbon and water. Each
						one keeps the sentence it came from, what the source counted, and
						what it left out.
					</p>
					<dl className="m-0 mt-8 grid grid-cols-2 border-2 sm:grid-cols-4">
						{HEADLINE_STATS.map(({ label, value }, i) => (
							<div
								className={`grid content-start gap-1.5 p-4 ${i % 2 === 1 ? "border-l-2" : ""} ${i >= 2 ? "border-t-2 sm:border-t-0" : ""} ${i === 2 ? "sm:border-l-2" : ""}`}
								key={label}
							>
								<dt className="caption order-2">{label}</dt>
								<dd className="numeral order-1 m-0 text-4xl">{value}</dd>
							</div>
						))}
					</dl>
					<p className="text-ink-soft mt-6 max-w-[38rem]">
						Figures are not averaged or reconciled. Where sources disagree, both
						are here. Numbers a company reports about itself are marked, because
						nobody outside can check them.{" "}
						<Link className="link text-ink" to="/methodology">
							How the site uses these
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
						<a
							className="btn-secondary"
							href={`${SOURCE_REPO.url}/blob/main/src/data/ai-impact.json`}
							rel="noopener"
						>
							<GitHubMark />
							View on GitHub
						</a>
					</div>
					<p className="data mt-3 mb-0">
						Compiled {DATASET_COMPILED} by {OPERATOR.name} ·{" "}
						<Link className="link" hash="the-dataset" to="/terms">
							{DATASET_LICENSE.name}
						</Link>{" "}
						· Missing a source, or a figure wrong?{" "}
						<Link className="link" search={{ topic: "data" }} to="/contact">
							Tell us
						</Link>
					</p>
					<ShareBar className="mt-6" page="data" />
				</div>

				<SourcePanel />
			</header>

			<div className="grid gap-x-12 lg:grid-cols-[15rem_1fr]">
				<TopicList
					counts={counts}
					onChange={chooseTopic}
					topic={topic}
					total={matching.length}
				/>

				<div
					className="min-w-0 scroll-mt-[calc(var(--header-height)_+_1rem)]"
					ref={resultsRef}
				>
					<search className="bg-paper z-10 grid gap-x-6 gap-y-3 border-y-2 py-3 sm:sticky sm:top-[calc(var(--header-height)_-_2px)] sm:grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_auto] lg:items-end">
						<label className="field">
							Search
							<input
								autoComplete="off"
								onChange={(event) => setQuery(event.currentTarget.value)}
								placeholder="Model, company or word"
								type="search"
								value={query}
							/>
						</label>
						<Select
							className="sm:w-64 lg:hidden"
							label="Topic"
							onChange={chooseTopic}
							options={topicOptions}
							value={topic}
						/>
						<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-1 lg:pb-2.5">
							<Checkbox
								checked={hideVendor}
								className="data"
								onChange={chooseHideVendor}
							>
								Hide company self-reports
							</Checkbox>
							<span aria-live="polite" className="data whitespace-nowrap">
								{shown.length} of {figures(DATASET.length)}
							</span>
						</div>
					</search>

					{shown.length === 0 && (
						<div className="panel mt-10 grid justify-items-start gap-4 p-6">
							<p className="m-0 text-lg">
								No figures match
								{query.trim() ? ` “${query.trim()}”` : ""}
								{topic === "all" ? "" : ` in ${TOPICS[topic]}`}
								{hideVendor ? " without company self-reports" : ""}.
							</p>
							<button
								className="btn-secondary"
								onClick={clearFilters}
								type="button"
							>
								Show all figures
							</button>
						</div>
					)}

					{(topic === "all" ? TOPICS_PRESENT : [topic]).map((t) => {
						const rows = shown.filter((d) => d.topic === t);
						if (rows.length === 0) {
							return null;
						}
						return (
							<section aria-labelledby={`topic-${t}`} className="pt-12" key={t}>
								<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
									<h2 className="display m-0 text-4xl" id={`topic-${t}`}>
										{TOPICS[t]}
									</h2>
									<span className="data">{figures(rows.length)}</span>
								</div>
								<ul className="m-0 mt-5 list-none border-y-2 p-0">
									{rows.map((d) => (
										<Record d={d} key={d.id} />
									))}
								</ul>
							</section>
						);
					})}

					{filtered && shown.length > 0 && (
						<p className="data mt-8 mb-0">
							Showing {shown.length} of {figures(DATASET.length)}.{" "}
							<button
								className="link cursor-pointer"
								onClick={clearFilters}
								type="button"
							>
								Show all
							</button>
						</p>
					)}
				</div>
			</div>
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
	// Links may leave every choice out (SearchSchemaInput types them as
	// optional). An unknown topic shows all topics.
	validateSearch: (search: DataSearch & SearchSchemaInput): DataSearch => ({
		q: queryParam(search.q),
		selfReports: search.selfReports === "hidden" ? "hidden" : undefined,
		topic: textParam(search.topic),
	}),
	component: DataPage,
});
