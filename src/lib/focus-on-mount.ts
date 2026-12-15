/**
 * A ref callback that focuses its element as it mounts, for what opens in
 * answer to a click: a confirmation, or a just-made token. Pass it as is, so
 * React calls it on mount only, not again on every render.
 */
export const focusOnMount = (element: HTMLElement | null): void => {
	element?.focus();
};
