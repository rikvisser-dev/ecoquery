/** A skipped transition still runs the update, so the page changes anyway. */
const ignoreSkip = () => {
	// Nothing to do: the update has run either way.
};

/**
 * Runs a page update inside a view transition where the browser has the API
 * and the tab is visible, and settles with the update itself.
 *
 * The browser skips a transition when the tab is hidden, or when another
 * navigation cuts in, and rejects the transition's `ready` and `finished`
 * promises when it does. Those are handled here, so a skipped animation is not
 * reported as an unhandled "InvalidStateError: Transition was aborted". Errors
 * from the update still reach the caller through `updateCallbackDone`.
 */
export const runInViewTransition = (
	update: () => Promise<void>
): Promise<void> => {
	const canAnimate =
		typeof document !== "undefined" &&
		typeof document.startViewTransition === "function" &&
		document.visibilityState === "visible";
	if (!canAnimate) {
		return update();
	}
	const transition = document.startViewTransition(update);
	transition.ready.catch(ignoreSkip);
	transition.finished.catch(ignoreSkip);
	return transition.updateCallbackDone;
};
