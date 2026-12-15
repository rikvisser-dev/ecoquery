import { useCallback, useEffect, useRef } from "react";
import type { Frame } from "#/lib/dither";
import { BAYER8, fbm, hash, noise } from "#/lib/dither";
import { isLand } from "#/lib/land";

/** The current --color-ink as RGB, so illustrations follow the palette. */
function inkColor(): [number, number, number] {
	const hex = getComputedStyle(document.documentElement)
		.getPropertyValue("--color-ink")
		.trim()
		.replace("#", "");
	const n = Number.parseInt(
		hex.length === 3 ? hex.replace(/./gu, "$&$&") : hex,
		16
	);
	if (Number.isNaN(n)) {
		return [18, 18, 18];
	}
	// biome-ignore lint/suspicious/noBitwiseOperators: unpacks 0xRRGGBB
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * A low-resolution canvas redrawn about 14 times a second while it is on
 * screen. `cell` is the size of one dithered numeral in CSS px; `fixed` makes a
 * square canvas of that many cells instead of fitting the element.
 */
export function DitherScene({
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
} & React.CanvasHTMLAttributes<HTMLCanvasElement>) {
	const ref = useRef<HTMLCanvasElement>(null);
	const frameRef = useRef(frame);
	frameRef.current = frame;

	useEffect(() => {
		const cv = ref.current;
		const ctx = cv?.getContext("2d");
		if (!(cv && ctx)) {
			return;
		}
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		let W = 0;
		let H = 0;
		let img: ImageData;

		const size = () => {
			W = fixed ?? Math.max(60, Math.ceil(cv.clientWidth / cell));
			H = fixed ?? Math.max(1, Math.round(cv.clientHeight / cell));
			cv.width = W;
			cv.height = H;
			img = ctx.createImageData(W, H);
		};
		const draw = (t: number) => {
			const ink = frameRef.current(W, H, t);
			const INK = inkColor();
			const d = img.data;
			for (let y = 0; y < H; y += 1) {
				for (let x = 0; x < W; x += 1) {
					const i = (y * W + x) * 4;
					d[i] = INK[0];
					d[i + 1] = INK[1];
					d[i + 2] = INK[2];
					d[i + 3] = ink(x, y) > BAYER8[(x % 8) + (y % 8) * 8] ? 255 : 0;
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

		let raf = 0;
		let last = 0;
		const loop = (t: number) => {
			if (t - last > 70) {
				last = t;
				const r = cv.getBoundingClientRect();
				if (r.bottom > 0 && r.top < window.innerHeight) {
					draw(t);
				}
			}
			raf = requestAnimationFrame(loop);
		};
		if (!still) {
			raf = requestAnimationFrame(loop);
		}

		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", onResize);
		};
	}, [cell, fixed]);

	return (
		<canvas
			aria-label={label}
			ref={ref}
			role="img"
			{...rest}
			className={`scene ${rest.className ?? ""}`}
		/>
	);
}

/** Earth's axial tilt, leaning the north pole to the right as on a desk globe. */
const TILT = (23.44 * Math.PI) / 180;
const TILT_COS = Math.cos(TILT);
const TILT_SIN = Math.sin(TILT);

/**
 * A lit Earth with real continents, clouds, stars and a satellite. It turns
 * west to east, as the Earth does. Drag to spin.
 */
export function Globe({ className }: { className?: string }) {
	const spin = useRef(0);
	const dragX = useRef<number | null>(null);

	const frame: Frame = useCallback((N, _H, t) => {
		// Longitude at the centre of the disc. Turning eastward brings places to
		// the west into view, so it falls over time. Starts over Europe and Africa.
		const lon0 = 0.35 - t * 0.000_22 + spin.current;
		const twinkle = Math.floor(t / 400);
		const o = t * 0.0008;
		const sx = Math.cos(o) * 1.13;
		const sz = Math.sin(o);
		const sy = -0.32 * Math.cos(o) - 0.1;
		const satVisible = sz > 0 || sx * sx + sy * sy > 1;
		const px = ((sx + 1.25) / 2.5) * N;
		const py = ((sy + 1.25) / 2.5) * N;
		return (x, y) => {
			if (satVisible && Math.abs(x - px) < 1.6 && Math.abs(y - py) < 1.6) {
				return 1;
			}
			const nx = (x / N) * 2.5 - 1.25;
			const ny = (y / N) * 2.5 - 1.25;
			const r2 = nx * nx + ny * ny;
			if (r2 > 1) {
				if (hash(x, y, 1) > 0.994 && hash(x, y, twinkle) > 0.3) {
					return 1; // star
				}
				return Math.max(0, 0.3 - (Math.sqrt(r2) - 1) * 2.4); // halo
			}
			const nz = Math.sqrt(1 - r2);
			// Screen (y points down) to the tilted globe: north up, east right.
			const north = nx * TILT_SIN - ny * TILT_COS;
			const east = nx * TILT_COS + ny * TILT_SIN;
			const lat = Math.asin(north);
			const lon = Math.atan2(east, nz) + lon0;
			const land = isLand(lat, lon);
			const cl = Math.cos(lat);
			const X = cl * Math.sin(lon);
			const Z = cl * Math.cos(lon);
			const cloud =
				fbm(X * 2.6 + t * 0.000_04, north * 3.4 + 20, Z * 2.6) > 0.68;
			const light = Math.max(0, -0.5 * nx - 0.45 * ny + 0.74 * nz);
			let shade = 1;
			if (cloud) {
				shade = 1.25;
			} else if (land) {
				shade = 0.4;
			}
			return 1 - light * shade;
		};
	}, []);

	const endDrag = useCallback(() => {
		dragX.current = null;
	}, []);
	const startDrag = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
		dragX.current = e.clientX;
		e.currentTarget.setPointerCapture(e.pointerId);
	}, []);
	const drag = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
		if (dragX.current === null) {
			return;
		}
		spin.current -= (e.clientX - dragX.current) * 0.012;
		dragX.current = e.clientX;
	}, []);

	return (
		<DitherScene
			cell={2}
			className={className}
			fixed={190}
			frame={frame}
			label="A dithered Earth turning, with a satellite in orbit. Drag to spin it."
			onPointerCancel={endDrag}
			onPointerDown={startDrag}
			onPointerMove={drag}
			onPointerUp={endDrag}
		/>
	);
}

/** A data centre at night: blinking racks, cooling towers, steam, a moon. */
const plant: Frame = (W, H, t) => {
	const g = H - 10;
	const bx0 = Math.floor(W * 0.08);
	const bx1 = Math.floor(W * 0.46);
	const bt = g - 40;
	const cx0 = Math.floor(W * 0.5);
	const cx1 = Math.floor(W * 0.58);
	const ct = g - 24;
	const towers = [W * 0.7, W * 0.83];
	const tt = g - 48;
	const mx = W * 0.93;
	const my = 15;
	const twinkle = Math.floor(t / 450);
	const halfWidth = (y: number) => 7 + 9 * ((y - tt - 16) / 30) ** 2;

	const ground = (x: number, y: number) => {
		if (y === g) {
			return 0;
		}
		return hash(x, y, 0) > 0.9 ? 1 : 0.8;
	};

	const serverHall = (x: number, y: number) => {
		const wx = (x - bx0 - 3) % 5;
		const wy = (y - bt - 5) % 7;
		const cx = Math.floor((x - bx0 - 3) / 5);
		const cy = Math.floor((y - bt - 5) / 7);
		const isLight =
			wx >= 0 &&
			wx < 2 &&
			wy >= 0 &&
			wy < 3 &&
			x < bx1 - 3 &&
			y < g - 5 &&
			y > bt + 4;
		if (isLight) {
			return hash(cx, cy, Math.floor(t / 520 + hash(cx, cy, 9) * 9)) > 0.4
				? 0
				: 1;
		}
		return y === bt + 2 || x === bx0 || x === bx1 - 1 ? 0 : 1;
	};

	const coolerBlock = (x: number, y: number) => {
		if (y === ct || x === cx0 || x === cx1 - 1) {
			return 0;
		}
		return (x - cx0) % 3 === 1 && y > ct + 3 && y < g - 3 ? 0.3 : 1;
	};

	/** Ink for a pixel on the tower centred at cx, or null beside it. */
	const tower = (x: number, y: number, cx: number) => {
		const w = halfWidth(y);
		if (Math.abs(x - cx) >= w) {
			return null;
		}
		if (y < tt + 2) {
			return 0.75;
		}
		if (Math.abs(x - cx) > w - 1.2) {
			return 0.9;
		}
		return 0.04 + 0.4 * (((x - cx) / w) * 0.5 + 0.5) ** 1.5;
	};

	/** How much of the sky shows through the steam above tower k (1 = all). */
	const steam = (x: number, y: number, k: number, cx: number) => {
		const h = tt - y;
		const px = x - cx - h * 0.32 - 3 * Math.sin(h * 0.14 + t * 0.0017 + k);
		const w = 8 + h * 0.5;
		if (Math.abs(px) >= w) {
			return 1;
		}
		const dens = fbm(x * 0.085 - t * 0.0005, y * 0.085 + t * 0.0013, k * 7);
		const puff = Math.min(1, Math.max(0, (dens - 0.33) * 3.8));
		return 1 - puff * (1 - Math.abs(px) / w) * Math.min(1, y / 7);
	};

	const moonOrStar = (x: number, y: number) => {
		const md = Math.hypot(x - mx, y - my);
		if (md < 7 && Math.hypot(x - mx - 3.5, y - my + 2) > 6.5) {
			return true; // crescent moon
		}
		return y < g - 34 && hash(x, y, 1) > 0.994 && hash(x, y, twinkle) > 0.3;
	};

	return (x, y) => {
		if (y >= g) {
			return ground(x, y);
		}
		if (x >= bx0 && x < bx1 && y >= bt) {
			return serverHall(x, y);
		}
		if (x >= cx0 && x < cx1 && y >= ct) {
			return coolerBlock(x, y);
		}

		let sky = 0.93 - 0.55 * (y / g) ** 1.6;
		for (const [k, cx] of towers.entries()) {
			if (y >= tt) {
				const ink = tower(x, y, cx);
				if (ink !== null) {
					return ink;
				}
			} else {
				sky *= steam(x, y, k, cx);
			}
		}

		return moonOrStar(x, y) ? 0 : sky;
	};
};

export function PlantScene() {
	return (
		<DitherScene
			cell={4}
			className="w-full"
			frame={plant}
			label="Illustration: a data centre at night, with blinking server lights and steam rising from cooling towers"
			style={{ height: 380 }}
		/>
	);
}

/** Sunrise, hills and wind turbines. */
const hills: Frame = (W, H, t) => {
	const back = new Float32Array(W);
	const front = new Float32Array(W);
	for (let x = 0; x < W; x += 1) {
		back[x] = H * 0.7 - 15 * noise(x * 0.022 + 10, 2.5, 0);
		front[x] = H * 0.88 - 11 * noise(x * 0.04 + 3, 0.5, 0);
	}
	const sx = W * 0.5;
	const sy = H * 0.5;
	const L = 12;
	const turbines = [0.14, 0.27, 0.71, 0.86].map((f, i) => {
		const tx = Math.floor(W * f);
		const a = t * (0.0014 + i * 0.0002) + i * 1.7;
		return {
			tx,
			hubY: back[tx] - 24,
			base: back[tx],
			blades: [0, 1, 2].map((k) => [
				Math.cos(a + k * 2.0944) * L,
				Math.sin(a + k * 2.0944) * L,
			]),
		};
	});

	/** Whether a pixel is on a turbine's mast or one of its blades. */
	const onTurbine = (tb: (typeof turbines)[number], x: number, y: number) => {
		const dx = x - tb.tx;
		const dy = y - tb.hubY;
		if (Math.abs(dx) > L + 1 || dy < -L - 1) {
			return false;
		}
		if (dx === 0 && dy >= 0 && y < tb.base) {
			return true;
		}
		for (const [bx, by] of tb.blades) {
			const u = Math.max(0, Math.min(1, (dx * bx + dy * by) / (L * L)));
			if (Math.hypot(dx - bx * u, dy - by * u) < 0.75) {
				return true;
			}
		}
		return false;
	};

	return (x, y) => {
		if (y >= front[x]) {
			return hash(x, y, 2) > 0.972 ? 0 : 1;
		}
		for (const tb of turbines) {
			if (onTurbine(tb, x, y)) {
				return 1;
			}
		}
		if (y >= back[x]) {
			return 0.5;
		}
		const d = Math.hypot(x - sx, y - sy);
		if (d < 15) {
			return 1;
		}
		return (
			Math.max(0, 0.4 - d / (W * 0.36)) +
			0.17 * Math.sin(d * 0.5 - t * 0.003) * Math.max(0, 1 - d / (W * 0.33))
		);
	};
};

export function HillsScene() {
	return (
		<DitherScene
			cell={4}
			className="w-full"
			frame={hills}
			label="Illustration: wind turbines turning on hills in front of a rising sun"
			style={{ height: 300 }}
		/>
	);
}
