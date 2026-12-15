import { describe, expect, it } from "vitest";

import {
	NEW_USER_SHARDS,
	PRIMARY_SHARD,
	SHARD_COUNT,
	shardForNewUser,
	toShard,
} from "./shard-routing";

describe(shardForNewUser, () => {
	it("spreads new users over the non-primary shards only", () => {
		const picks = [0, 0.34, 0.67, 0.999999].map((r) =>
			shardForNewUser(() => r)
		);
		expect(picks).toStrictEqual([1, 2, 3, 3]);
		expect(picks).not.toContain(PRIMARY_SHARD);
	});

	it("only picks shards that exist", () => {
		for (const shard of NEW_USER_SHARDS) {
			expect(shard).toBeGreaterThan(PRIMARY_SHARD);
			expect(shard).toBeLessThan(SHARD_COUNT);
		}
	});
});

describe(toShard, () => {
	it("keeps users from before sharding on the primary", () => {
		expect(toShard(undefined)).toBe(PRIMARY_SHARD);
		expect(toShard(null)).toBe(PRIMARY_SHARD);
	});

	it("passes known shards through", () => {
		expect(toShard(0)).toBe(0);
		expect(toShard(3)).toBe(3);
	});

	it("refuses to guess for an unknown shard", () => {
		expect(() => toShard(SHARD_COUNT)).toThrow("Unknown usage shard");
		expect(() => toShard(-1)).toThrow("Unknown usage shard");
		expect(() => toShard(1.5)).toThrow("Unknown usage shard");
	});
});
