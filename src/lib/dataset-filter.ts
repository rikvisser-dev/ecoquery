/*
 * Narrowing the dataset on the data page: by topic, by a typed search, and
 * with or without company self-reports.
 */

import type { Datum, SourceType, Topic } from "#/data/schema";
import { SOURCE_TYPES, TOPICS } from "#/data/schema";

export interface DatasetFilter {
	hideVendor: boolean;
	/** What the visitor typed in the search box */
	query: string;
	topic: Topic | "all";
}

const DIACRITICS = /\p{Diacritic}/gu;
const SPACES = /\s+/u;

/** Lower case, accents dropped, so "Energie" finds "énergie". */
const fold = (text: string): string =>
	text.normalize("NFD").replaceAll(DIACRITICS, "").toLowerCase();

/** The words of a search. Empty when nothing was typed. */
export const searchWords = (query: string): string[] =>
	fold(query).split(SPACES).filter(Boolean);

/** Everything a search looks through for one record. */
const searchText = (d: Datum): string =>
	fold(
		[
			d.metric,
			d.subject,
			d.unit,
			d.quote,
			d.source.publisher,
			d.source.title,
			d.source.published,
			TOPICS[d.topic],
			SOURCE_TYPES[d.source.type],
		].join(" ")
	);

const cache = new WeakMap<Datum, string>();
const cachedSearchText = (d: Datum): string => {
	let text = cache.get(d);
	if (text === undefined) {
		text = searchText(d);
		cache.set(d, text);
	}
	return text;
};

/** Every word of the search appears somewhere in the record, in any order. */
export const matchesSearch = (d: Datum, words: readonly string[]): boolean => {
	const text = cachedSearchText(d);
	return words.every((word) => text.includes(word));
};

/** Records that pass the search and the self-report choice, any topic. */
export const filterIgnoringTopic = (
	data: readonly Datum[],
	{ hideVendor, query }: Pick<DatasetFilter, "hideVendor" | "query">
): Datum[] => {
	const words = searchWords(query);
	return data.filter(
		(d) =>
			!(hideVendor && d.source.type === "vendor") && matchesSearch(d, words)
	);
};

/** How many records each topic has, in the order topics are listed. */
export const countByTopic = (data: readonly Datum[]): Map<Topic, number> => {
	const counts = new Map<Topic, number>();
	for (const d of data) {
		counts.set(d.topic, (counts.get(d.topic) ?? 0) + 1);
	}
	return counts;
};

/** How many records each kind of publisher has, most first. */
export const countBySource = (
	data: readonly Datum[]
): [SourceType, number][] => {
	const counts = new Map<SourceType, number>();
	for (const d of data) {
		counts.set(d.source.type, (counts.get(d.source.type) ?? 0) + 1);
	}
	const sorted = [...counts];
	sorted.sort((a, b) => b[1] - a[1]);
	return sorted;
};
