import { useNavigate } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { useCallback, useEffect, useState } from "react";

export interface PageSection {
	id: string;
	label: string;
}

/** A section counts as the one being read once its top is this far up the window */
const READING_LINE = 0.3;
/** Leeway, in px, in telling that the page is scrolled to its end */
const END_SLACK_PX = 2;

/**
 * The section being read: the last whose top has passed the reading line, or
 * the last of all once the page can't scroll further, as it may never reach
 * the line.
 */
const sectionInView = (sections: readonly PageSection[]): string => {
	const { innerHeight, scrollY } = window;
	const atEnd =
		scrollY > 0 &&
		innerHeight + scrollY >=
			document.documentElement.scrollHeight - END_SLACK_PX;
	if (atEnd) {
		return sections.at(-1)?.id ?? "";
	}
	let current = sections[0]?.id ?? "";
	for (const { id } of sections) {
		const top = document.querySelector(`#${id}`)?.getBoundingClientRect().top;
		if (top !== undefined && top <= innerHeight * READING_LINE) {
			current = id;
		}
	}
	return current;
};

/** Follows scrolling, at most once a frame, to tell which section is in view. */
const useSectionInView = (sections: readonly PageSection[]): string => {
	const [current, setCurrent] = useState(sections[0]?.id ?? "");
	useEffect(() => {
		let frame = 0;
		const update = () => {
			frame = 0;
			setCurrent(sectionInView(sections));
		};
		const schedule = () => {
			if (frame === 0) {
				frame = requestAnimationFrame(update);
			}
		};
		update();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
		};
	}, [sections]);
	return current;
};

/**
 * Scrolls to a section and focuses its heading (`#<id>-title`), as following
 * a link to it would, then puts it in the address through the router. A plain
 * link to #id makes the router redraw the page with the page-change wipe.
 */
export const useJumpToSection = () => {
	const navigate = useNavigate();
	return useCallback(
		async (event: MouseEvent<HTMLAnchorElement>) => {
			const elsewhere =
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey;
			if (elsewhere) {
				return;
			}
			event.preventDefault();
			const id = event.currentTarget.hash.slice(1);
			// Smooth unless the visitor asks for reduced motion, as set in styles.css
			document.querySelector(`#${id}`)?.scrollIntoView();
			document
				.querySelector<HTMLElement>(`#${id}-title`)
				?.focus({ preventScroll: true });
			await navigate({
				hash: id,
				hashScrollIntoView: false,
				replace: true,
				resetScroll: false,
				to: ".",
				viewTransition: false,
			});
		},
		[navigate]
	);
};

/**
 * A page's sections, marking the one in view as the page scrolls: a row of
 * boxes on narrow screens, a sticky column beside the page on wide ones.
 * Pass `sections` as a constant, so scrolling isn't re-subscribed each render.
 */
export const SectionNav = ({
	label,
	sections,
}: {
	/** Names the list for screen readers, such as "Settings sections" */
	label: string;
	sections: readonly PageSection[];
}) => {
	const current = useSectionInView(sections);
	const jump = useJumpToSection();
	return (
		<nav aria-label={label} className="lg:sticky lg:top-28 lg:self-start">
			<p className="caption m-0 mb-3">On this page</p>
			<ul className="section-nav">
				{sections.map(({ id, label: text }) => (
					<li key={id}>
						<a
							aria-current={id === current ? "true" : undefined}
							href={`#${id}`}
							onClick={jump}
						>
							{text}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
};
