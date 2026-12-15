import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import { db } from "./index.ts";
import { withReadReplicas } from "./replication.ts";
import * as schema from "./schema.ts";
import { SHARD_COUNT, toShard } from "./shard-routing.ts";

/** Shard databases, in shard order, starting at shard 1. */
const shardBindings = [env.USAGE_SHARD_1, env.USAGE_SHARD_2, env.USAGE_SHARD_3];

/**
 * One Drizzle client per shard. Shard 0 is the primary client itself. The
 * shards are typed with the full schema so every client has the same type;
 * queries only touch the usage tables, which every shard has.
 */
const usageDbs = [
	db,
	...shardBindings.map((binding, i) =>
		drizzle(withReadReplicas(binding, `d1-bookmark-${i + 1}`), { schema })
	),
];

if (usageDbs.length !== SHARD_COUNT) {
	throw new Error(
		`SHARD_COUNT is ${SHARD_COUNT} but ${usageDbs.length} databases are bound`
	);
}

/** The database that holds a user's usage data. */
export const usageDb = (shard: number) => {
	const client = usageDbs[shard];
	if (!client) {
		throw new Error(`No database for usage shard ${shard}`);
	}
	return client;
};

/**
 * Deletes everything a user has in their usage shard. Shard 0 rows go with
 * the user row by foreign-key cascade, but shard databases have no user table,
 * so account deletion calls this first.
 */
export const deleteUsageData = async (userId: string): Promise<void> => {
	const [row] = await db
		.select({ shard: schema.user.shard })
		.from(schema.user)
		.where(eq(schema.user.id, userId));
	const shardDb = usageDb(toShard(row?.shard));
	await shardDb.batch([
		shardDb
			.delete(schema.usageEntry)
			.where(eq(schema.usageEntry.userId, userId)),
		shardDb
			.delete(schema.chatImport)
			.where(eq(schema.chatImport.userId, userId)),
		shardDb
			.delete(schema.userSettings)
			.where(eq(schema.userSettings.userId, userId)),
	]);
};
