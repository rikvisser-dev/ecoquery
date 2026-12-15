/*
 * Readers for routes' `validateSearch`. Route options load with the app's
 * first script on every page, and zod there added 80 KB of minified code to it.
 *
 * The router has already JSON-parsed each value, so `?page=2` arrives as the
 * number 2 and `?tool=Claude` as a string.
 */

/** A value that should be text. Anything else, missing included, is undefined. */
export const textParam = (value: unknown): string | undefined =>
	typeof value === "string" ? value : undefined;

/** A page number counted from 1. Missing or invalid ones are 1. */
export const pageParam = (value: unknown): number =>
	typeof value === "number" && Number.isInteger(value) && value >= 1
		? value
		: 1;

/** One of a fixed set of words. Anything else, missing included, is the fallback. */
export const choiceParam = <T extends string>(
	value: unknown,
	choices: readonly T[],
	fallback: T
): T => choices.find((choice) => choice === value) ?? fallback;
