import type { RefObject } from "react";
import { useEffect, useLayoutEffect, useState } from "react";

export interface Placement {
	/** "end" lines the popover up with the trigger's right edge */
	align: "start" | "end";
	side: "bottom" | "top";
}

const VIEWPORT_MARGIN = 12;
const DEFAULT_PLACEMENT: Placement = { align: "start", side: "bottom" };

interface DismissOptions {
	anchorRef: RefObject<HTMLElement | null>;
	onDismiss: () => void;
	open: boolean;
	rootRef: RefObject<HTMLElement | null>;
}

/**
 * Closes something that opened from a trigger: a press or focus anywhere
 * outside `root` dismisses it, as does Escape, which also hands focus back
 * to the trigger.
 */
export const useDismiss = ({
	anchorRef,
	onDismiss,
	open,
	rootRef,
}: DismissOptions): void => {
	useEffect(() => {
		if (!open) {
			return;
		}
		const onOutside = (event: Event) => {
			const inside =
				event.target instanceof Node && rootRef.current?.contains(event.target);
			if (!inside) {
				onDismiss();
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") {
				return;
			}
			event.preventDefault();
			onDismiss();
			anchorRef.current?.focus();
		};
		document.addEventListener("pointerdown", onOutside);
		document.addEventListener("focusin", onOutside);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onOutside);
			document.removeEventListener("focusin", onOutside);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [open, onDismiss, rootRef, anchorRef]);
};

/**
 * Shared behaviour for a popover hanging off a trigger: it is dismissed as
 * by useDismiss, and opens upwards or right-aligned when there is no room
 * below or to the right.
 */
export const usePopover = ({
	anchorRef,
	onDismiss,
	open,
	popoverRef,
	rootRef,
}: DismissOptions & {
	popoverRef: RefObject<HTMLElement | null>;
}): Placement => {
	const [placement, setPlacement] = useState(DEFAULT_PLACEMENT);

	useDismiss({ anchorRef, onDismiss, open, rootRef });

	// Measured before paint, so a flipped popover never flashes on the wrong
	// side, and again whenever the page scrolls or resizes underneath it
	useLayoutEffect(() => {
		if (!open) {
			return;
		}
		const place = () => {
			const anchor = anchorRef.current;
			const popover = popoverRef.current;
			if (!(anchor && popover)) {
				return;
			}
			const box = anchor.getBoundingClientRect();
			const below = window.innerHeight - box.bottom;
			const next: Placement = {
				align:
					box.left + popover.offsetWidth > window.innerWidth - VIEWPORT_MARGIN
						? "end"
						: "start",
				side:
					below < popover.offsetHeight + VIEWPORT_MARGIN && box.top > below
						? "top"
						: "bottom",
			};
			setPlacement((current) =>
				current.align === next.align && current.side === next.side
					? current
					: next
			);
		};
		place();
		let frame = 0;
		const onMove = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(place);
		};
		window.addEventListener("scroll", onMove, { capture: true, passive: true });
		window.addEventListener("resize", onMove);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", onMove, { capture: true });
			window.removeEventListener("resize", onMove);
		};
	}, [open, anchorRef, popoverRef]);

	return placement;
};
