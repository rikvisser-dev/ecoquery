import { useCallback, useEffect, useEffectEvent, useMemo, useRef } from "react";

import type { Frame } from "#/lib/dither";
import { BAYER8 } from "#/lib/dither";
import { globeFrames, hills, plant } from "#/lib/dither-scenes";

/** The current --color-ink as RGB, so illustrations follow the palette. */
const inkColor = (): [number, number, number] => {
	const hex = getComputedStyle(document.documentElement)
		.getPropertyValue("--color-ink")
		.trim()
		.replace("#", "");
	const n = Number.parseInt(
		hex.length === 3 ? hex.replaceAll(/./gu, "$&$&") : hex,
		16
	);
	if (Number.isNaN(n)) {
		return [18, 18, 18];
	}
	// oxlint-disable-next-line no-bitwise -- unpacks 0xRRGGBB
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Time between frames: about 14 a second, for a stepped look. */
const FRAME_MS = 70;

/**
 * A low-resolution canvas redrawn about 14 times a second while it is on
 * screen. `cell` is the size of one dithered numeral in CSS px; `fixed` makes a
 * square canvas of that many cells instead of fitting the element.
 */
export const DitherScene = ({
	frame,
	cell,
	fixed,
	label,
	...rest
}: {
	frame: Frame;
	cell: number;
	fixed?: number;
	label: string;
} & React.CanvasHTMLAttributes<HTMLCanvasElement>) => {
	const ref = useRef<HTMLCanvasElement>(null);
	// The running loop always draws the latest frame without restarting.
	const inkAt = useEffectEvent((W: number, H: number, t: number) =>
		frame(W, H, t)
	);

	useEffect(() => {
		const cv = ref.current;
		const ctx = cv?.getContext("2d");
		if (!(cv && ctx)) {
			return;
		}
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		// Read once rather than every frame: the palette never changes.
		const [red, green, blue] = inkColor();
		let W = 0;
		let H = 0;
		let img: ImageData;

		const size = () => {
			W = fixed ?? Math.max(60, Math.ceil(cv.clientWidth / cell));
			H = fixed ?? Math.max(1, Math.round(cv.clientHeight / cell));
			cv.width = W;
			cv.height = H;
			img = ctx.createImageData(W, H);
			// Every pixel is ink; frames only switch them on and off.
			const d = img.data;
			for (let i = 0; i < d.length; i += 4) {
				d[i] = red;
				d[i + 1] = green;
				d[i + 2] = blue;
			}
		};
		const draw = (t: number) => {
			const ink = inkAt(W, H, t);
			const d = img.data;
			for (let y = 0; y < H; y += 1) {
				const alpha = y * W * 4 + 3;
				const bayerRow = (y % 8) * 8;
				for (let x = 0; x < W; x += 1) {
					d[alpha + x * 4] = ink(x, y) > BAYER8[(x % 8) + bayerRow] ? 255 : 0;
				}
			}
			ctx.putImageData(img, 0, 0);
		};
		const onResize = () => {
			size();
			draw(performance.now());
		};

		size();
		draw(100);
		window.addEventListener("resize", onResize);

		// The loop runs only while the canvas is on screen, so a scene scrolled
		// out of view costs nothing.
		let raf = 0;
		let last = 0;
		const loop = (t: number) => {
			if (t - last > FRAME_MS) {
				last = t;
				draw(t);
			}
			raf = requestAnimationFrame(loop);
		};
		const visibility = new IntersectionObserver((entries) => {
			cancelAnimationFrame(raf);
			if (entries.at(-1)?.isIntersecting) {
				raf = requestAnimationFrame(loop);
			}
		});
		if (!still) {
			visibility.observe(cv);
		}

		return () => {
			cancelAnimationFrame(raf);
			visibility.disconnect();
			window.removeEventListener("resize", onResize);
		};
	}, [cell, fixed]);

	return (
		<canvas
			aria-label={label}
			ref={ref}
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an animated canvas can't be an <img>; the role gives it its label
			role="img"
			{...rest}
			className={`scene ${rest.className ?? ""}`}
		/>
	);
};

/**
 * A lit Earth with real continents, clouds, stars and a satellite. It turns
 * west to east, as the Earth does. Drag to spin.
 */
/** Globe frames, and a way to turn the globe when it's dragged. */
const draggableGlobe = () => {
	let spin = 0;
	return {
		frame: globeFrames(() => spin),
		turn: (radians: number) => {
			spin += radians;
		},
	};
};

export const Globe = ({ className }: { className?: string }) => {
	const globe = useMemo(() => draggableGlobe(), []);
	const dragX = useRef<number | null>(null);

	const endDrag = useCallback(() => {
		dragX.current = null;
	}, []);
	const startDrag = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
		dragX.current = e.clientX;
		e.currentTarget.setPointerCapture(e.pointerId);
	}, []);
	const drag = useCallback(
		(e: React.PointerEvent<HTMLCanvasElement>) => {
			if (dragX.current === null) {
				return;
			}
			globe.turn((dragX.current - e.clientX) * 0.012);
			dragX.current = e.clientX;
		},
		[globe]
	);

	return (
		<DitherScene
			cell={2}
			className={className}
			fixed={190}
			frame={globe.frame}
			label="A dithered Earth turning, with a satellite in orbit. Drag to spin it."
			onPointerCancel={endDrag}
			onPointerDown={startDrag}
			onPointerMove={drag}
			onPointerUp={endDrag}
		/>
	);
};

export const PlantScene = () => (
	<DitherScene
		cell={4}
		className="w-full"
		frame={plant}
		label="Illustration: a data centre at night, with blinking server lights and steam rising from cooling towers"
		style={{ height: 380 }}
	/>
);

export const HillsScene = () => (
	<DitherScene
		cell={4}
		className="w-full"
		frame={hills}
		label="Illustration: wind turbines turning on hills in front of a rising sun"
		style={{ height: 300 }}
	/>
);
