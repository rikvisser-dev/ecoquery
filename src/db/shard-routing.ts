/**
 * Which database holds a user's usage data. Shard 0 is the primary database,
 * which also holds auth and every user who signed up before sharding, so
 * their data never had to move. Shards 1 and up are separate D1 databases
 * (USAGE_SHARD_n in cloudflare.config.ts). A user's shard is stored on their
 * user row and never changes on its own.
 */
export const SHARD_COUNT = 4;

/** The shard for users whose row predates sharding. */
export const PRIMARY_SHARD = 0;

/**
 * Shards that take new sign-ups. The primary already carries auth and all
 * earlier users, so new users go to the others. To add capacity, create a
 * database, bind it, raise SHARD_COUNT and list it here.
 */
export const NEW_USER_SHARDS: readonly number[] = [1, 2, 3];

export const shardForNewUser = (random: () => number = Math.random): number =>
	NEW_USER_SHARDS[Math.floor(random() * NEW_USER_SHARDS.length)] ??
	PRIMARY_SHARD;

/**
 * A user's shard from their user row or session. Missing means the row (or a
 * session cookie) is older than sharding: shard 0. Anything else that isn't a
 * known shard is an error, never a guess, so data can't land in the wrong
 * database.
 */
export const toShard = (value: number | null | undefined): number => {
	if (value === null || value === undefined) {
		return PRIMARY_SHARD;
	}
	if (!Number.isInteger(value) || value < 0 || value >= SHARD_COUNT) {
		throw new Error(`Unknown usage shard: ${value}`);
	}
	return value;
};
