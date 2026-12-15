import { setTimeout as nextTurn } from "node:timers/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import { runInViewTransition } from "./view-transition";

const invalidState = () =>
	new DOMException(
		"Transition was aborted because of invalid state",
		"InvalidStateError"
	);

type StartViewTransition = (update: () => Promise<void>) => {
	finished: Promise<void>;
	ready: Promise<void>;
	updateCallbackDone: Promise<void>;
};

/**
 * A stand-in for document.startViewTransition that behaves like a browser
 * skipping the transition: the update still runs, `ready` rejects.
 */
const skippingDocument = (visibilityState: DocumentVisibilityState) => {
	const startViewTransition = vi.fn<StartViewTransition>((update) => {
		const updateCallbackDone = Promise.resolve().then(update);
		return {
			updateCallbackDone,
			ready: Promise.reject(invalidState()),
			finished: updateCallbackDone,
		};
	});
	vi.stubGlobal("document", { visibilityState, startViewTransition });
	return startViewTransition;
};

describe(runInViewTransition, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("runs the update when the browser skips the transition, without an unhandled rejection", async () => {
		const start = skippingDocument("visible");
		const update = vi.fn<() => Promise<void>>(() => Promise.resolve());

		await runInViewTransition(update);
		// Vitest fails the run on an unhandled rejection; give it a turn to fire
		await nextTurn(0);

		expect(start).toHaveBeenCalledOnce();
		expect(update).toHaveBeenCalledOnce();
	});

	it("skips the transition while the tab is hidden", async () => {
		const start = skippingDocument("hidden");
		const update = vi.fn<() => Promise<void>>(() => Promise.resolve());

		await runInViewTransition(update);

		expect(start).not.toHaveBeenCalled();
		expect(update).toHaveBeenCalledOnce();
	});

	it("passes errors from the update on to the caller", async () => {
		skippingDocument("visible");
		const failure = new Error("loader failed");

		await expect(
			runInViewTransition(() => Promise.reject(failure))
		).rejects.toBe(failure);
	});
});
