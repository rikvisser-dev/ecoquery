import raw from "./ai-impact.json";
import type { Datum } from "./schema";

export const DATASET = raw as Datum[];
export const DATASET_COMPILED = "2026-12";

const BY_ID = new Map(DATASET.map((d) => [d.id, d]));

/** Looks up a record the model or the site cites. Throws on a bad id. */
export const record = (id: string): Datum => {
	const d = BY_ID.get(id);
	if (!d) {
		throw new Error(`No dataset record with id ${id}`);
	}
	return d;
};

/** Distinct documents the records were read from. */
export const SOURCE_COUNT = new Set(DATASET.map((d) => d.source.url)).size;
