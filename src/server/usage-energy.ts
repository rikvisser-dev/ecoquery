import { sql } from "drizzle-orm";

import { usageEntry } from "#/db/schema";
import { INTERACTION_TYPES, totalWhPerUnit } from "#/lib/impact";

/**
 * Energy for a row, worked out from its count with the current model rather
 * than read from the stored `energy_wh`, so revised figures apply to past
 * usage too. The coefficients are numbers from our own code, not user input.
 *
 * Not in ./usage.ts: the browser loads that module for its server-function
 * stubs, and a value exported from it stays in the browser bundle along with
 * drizzle and the table definitions.
 */
export const energyWh = sql<number>`(${usageEntry.count} * case ${usageEntry.kind} ${sql.raw(
	Object.keys(INTERACTION_TYPES)
		.map((k) => `when '${k}' then ${totalWhPerUnit(k)}`)
		.join(" ")
)} else 0 end)`;
