import { useEffect, useRef } from "react";

/**
 * Plays its children's entrance transitions when scrolled into view. Content
 * that is already on screen at load, or rendered without JavaScript, is never
 * hidden: the "pre" (hidden) state is only applied to what starts below the fold.
 */
export const Reveal = ({
	children,
	className = "",
}: {
	children: React.ReactNode;
	className?: string;
}) => {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const el = ref.current;
		if (!el) {
			return;
		}
		const inView = () =>
			el.getBoundingClientRect().top < window.innerHeight * 0.85;
		if (inView()) {
			return;
		}

		el.classList.add("pre");
		const stop = () => {
			window.removeEventListener("scroll", check);
			window.removeEventListener("resize", check);
		};
		const check = () => {
			if (!inView()) {
				return;
			}
			el.classList.remove("pre");
			stop();
		};
		window.addEventListener("scroll", check, { passive: true });
		window.addEventListener("resize", check);
		return stop;
	}, []);

	return (
		<div className={className} ref={ref}>
			{children}
		</div>
	);
};
