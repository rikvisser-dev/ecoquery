/**
 * The frames of the site's dithered illustrations: a globe, a data centre at
 * night, and wind turbines at sunrise. `src/components/dither-scene.tsx` draws
 * them on the page; `scripts/readme-art.ts` renders them for the README.
 */
import type { Frame } from "#/lib/dither";
import { fbm, fbmAbove, hash, noise } from "#/lib/dither";
import { isLand } from "#/lib/land";

/** Earth's axial tilt, leaning the north pole to the right as on a desk globe. */
const TILT = (23.44 * Math.PI) / 180;
const TILT_COS = Math.cos(TILT);
const TILT_SIN = Math.sin(TILT);
/** Fractal noise above this is cloud. */
const CLOUD = 0.68;
/** How fast the globe turns, in radians a millisecond. */
export const GLOBE_TURN_PER_MS = 0.00022;
/** How fast the satellite orbits, in radians a millisecond. */
export const SATELLITE_PER_MS = 0.0008;

/**
 * For each pixel of an N-cell globe, the point of the Earth it shows before
 * the Earth turns, and how lit it is: everything that is the same in every
 * frame. Only longitude changes as the globe spins.
 */
const globeGeometry = (N: number) => {
	const pixels = N * N;
	const onDisc = new Uint8Array(pixels);
	const light = new Float64Array(pixels);
	const lat = new Float64Array(pixels);
	const cosLat = new Float64Array(pixels);
	const north = new Float64Array(pixels);
	const lon = new Float64Array(pixels);
	for (let y = 0; y < N; y += 1) {
		for (let x = 0; x < N; x += 1) {
			const nx = (x / N) * 2.5 - 1.25;
			const ny = (y / N) * 2.5 - 1.25;
			const r2 = nx * nx + ny * ny;
			if (r2 <= 1) {
				const i = y * N + x;
				const nz = Math.sqrt(1 - r2);
				// Screen (y points down) to the tilted globe: north up, east right.
				north[i] = nx * TILT_SIN - ny * TILT_COS;
				const east = nx * TILT_COS + ny * TILT_SIN;
				lat[i] = Math.asin(north[i]);
				cosLat[i] = Math.cos(lat[i]);
				lon[i] = Math.atan2(east, nz);
				light[i] = Math.max(0, -0.5 * nx - 0.45 * ny + 0.74 * nz);
				onDisc[i] = 1;
			}
		}
	}
	return { N, onDisc, light, lat, cosLat, north, lon };
};

/** Ink for a pixel off the disc: a twinkling star, or the halo round the Earth. */
const space = (x: number, y: number, N: number, twinkle: number) => {
	if (hash(x, y, 1) > 0.994 && hash(x, y, twinkle) > 0.3) {
		return 1;
	}
	const nx = (x / N) * 2.5 - 1.25;
	const ny = (y / N) * 2.5 - 1.25;
	return Math.max(0, 0.3 - (Math.hypot(nx, ny) - 1) * 2.4);
};

/**
 * Frames of a lit Earth with real continents, clouds, stars and a satellite.
 * `spin` is how far it has been dragged, in radians. The pixels' positions on
 * the Earth are worked out once, and noise is skipped where it can't show:
 * on the night side, and in octaves that can't change cloud to clear.
 */
export const globeFrames = (spin: () => number): Frame => {
	let geometry: ReturnType<typeof globeGeometry> | undefined;
	return (N, _H, t) => {
		if (geometry?.N !== N) {
			geometry = globeGeometry(N);
		}
		const { onDisc, light, lat, cosLat, north, lon } = geometry;
		// Longitude at the centre of the disc. Turning eastward brings places to
		// the west into view, so it falls over time. Starts over Europe and Africa.
		const lon0 = 0.35 - t * GLOBE_TURN_PER_MS + spin();
		const drift = t * 0.00004;
		const twinkle = Math.floor(t / 400);
		const o = t * SATELLITE_PER_MS;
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
			const i = y * N + x;
			if (!onDisc[i]) {
				return space(x, y, N, twinkle);
			}
			const lit = light[i];
			// Night: dark whatever is below
			if (lit === 0) {
				return 1;
			}
			const l = lon[i] + lon0;
			const cl = cosLat[i];
			let shade = 1;
			if (
				fbmAbove(
					cl * Math.sin(l) * 2.6 + drift,
					north[i] * 3.4 + 20,
					cl * Math.cos(l) * 2.6,
					CLOUD
				)
			) {
				shade = 1.25;
			} else if (isLand(lat[i], l)) {
				shade = 0.4;
			}
			return 1 - lit * shade;
		};
	};
};

/** A data centre at night: blinking racks, cooling towers, steam, a moon. */
export const plant: Frame = (W, H, t) => {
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
		// Crescent moon
		if (md < 7 && Math.hypot(x - mx - 3.5, y - my + 2) > 6.5) {
			return true;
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

/**
 * Each turbine turns this much faster than the one before, in radians a
 * millisecond; the first turns 7 times as fast.
 */
const TURBINE_STEP_PER_MS = 0.0002;
/**
 * After this long the hills look as they started: every turbine has turned a
 * whole number of thirds (its three blades look alike), and the sun's ripples
 * have moved on by whole waves.
 */
export const HILLS_LOOP_MS = (2 * Math.PI) / 3 / TURBINE_STEP_PER_MS;

/** Sunrise, hills and wind turbines. */
export const hills: Frame = (W, H, t) => {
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
		const a = t * TURBINE_STEP_PER_MS * (7 + i) + i * 1.7;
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
