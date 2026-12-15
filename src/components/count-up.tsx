import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const subscribe = () => () => {
	// Nothing to unsubscribe from: the snapshot never changes on the client.
};

/**
 * Eases a number towards its target.
 *
 * On the server and while hydrating it returns the target straight away, so
 * server-rendered pages never show a zero or mismatch. When a component is
 * mounted by in-app navigation it counts up from zero, and later changes ease
 * from the old value to the new one.
 */
export const useTween = (target: number, ms = 900): number => {
	// True on the server and during hydration, false for client-side mounts.
	const hydrating = useSyncExternalStore<boolean>(
		subscribe,
		() => false,
		() => true
	);
	const [value, setValue] = useState(hydrating ? target : 0);
	const current = useRef(value);

	useEffect(() => {
		if (current.current === target) {
			return;
		}
		// With reduced motion the first frame jumps straight to the target.
		const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
			? 0
			: ms;
		const start = current.current;
		const t0 = performance.now();
		let raf = 0;
		const tick = (now: number) => {
			const p = duration > 0 ? Math.min(1, (now - t0) / duration) : 1;
			const v =
				p === 1 ? target : start + (target - start) * (1 - (1 - p) ** 3);
			current.current = v;
			setValue(v);
			if (p < 1) {
				raf = requestAnimationFrame(tick);
			}
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [target, ms]);

	return value;
};

export const CountUp = ({
	value,
	format,
}: {
	value: number;
	format: (n: number) => string;
}) => <>{format(useTween(value))}</>;
