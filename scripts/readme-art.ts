/**
 * Renders the site's dithered illustrations as looping GIFs for the README
 * (`npm run readme-art`, written to .github/readme/). The frames come from
 * `src/lib/dither-scenes.ts`, the same ones the home page draws, in the
 * site's ink on paper. Run it again after changing a scene.
 *
 * GitHub shows GIFs but not canvases, and a two-colour GIF suits a 1-bit
 * dither: each frame stores only the box that changed since the one before.
 */
import { mkdir, writeFile } from "node:fs/promises";

import type { Frame } from "#/lib/dither";
import { BAYER8 } from "#/lib/dither";
import {
	GLOBE_TURN_PER_MS,
	HILLS_LOOP_MS,
	SATELLITE_PER_MS,
	globeFrames,
	hills,
	plant,
} from "#/lib/dither-scenes";

/** The site's paper and ink (`--color-paper`, `--color-ink`). */
const PAPER = [0xf1, 0xef, 0xe4];
const INK = [0x0e, 0x3b, 0x2e];
/** Palette indexes; the third marks a pixel that hasn't changed. */
const PAPER_INDEX = 0;
const INK_INDEX = 1;
const UNCHANGED = 2;
/** LZW starts from 2-bit codes, enough for a 4-colour palette. */
const MIN_CODE_SIZE = 2;
const MAX_CODES = 4096;
/** Graphic control flags: keep the previous frame (1 << 2), transparency on (1). */
const DISPOSE_KEEP_TRANSPARENT = 0b101;

interface Scene {
	name: string;
	frame: Frame;
	/** Canvas size in cells. */
	width: number;
	height: number;
	/** CSS pixels per cell, as on the site. */
	scale: number;
	frames: number;
	/** Time on the scene's clock for frame i, in milliseconds. */
	time: (i: number) => number;
	/** Time each frame shows, in hundredths of a second. */
	delay: number;
}

/** One frame as palette indexes, a byte per cell. */
const draw = (scene: Scene, t: number): Uint8Array => {
	const { width: W, height: H } = scene;
	const ink = scene.frame(W, H, t);
	const cells = new Uint8Array(W * H);
	for (let y = 0; y < H; y += 1) {
		const bayerRow = (y % 8) * 8;
		for (let x = 0; x < W; x += 1) {
			cells[y * W + x] =
				ink(x, y) > BAYER8[(x % 8) + bayerRow] ? INK_INDEX : PAPER_INDEX;
		}
	}
	return cells;
};

/** GIF's variable-width LZW, packed into 255-byte sub-blocks. */
const lzw = (indexes: Uint8Array): number[] => {
	const clear = 2 ** MIN_CODE_SIZE;
	const end = clear + 1;
	const bytes: number[] = [];
	let codeSize = MIN_CODE_SIZE + 1;
	let next = end + 1;
	let table = new Map<number, number>();
	let bits = 0;
	let bitCount = 0;
	const emit = (code: number) => {
		bits += code * 2 ** bitCount;
		bitCount += codeSize;
		while (bitCount >= 8) {
			bytes.push(bits % 256);
			bits = Math.floor(bits / 256);
			bitCount -= 8;
		}
	};

	emit(clear);
	let [prefix] = indexes;
	for (let i = 1; i < indexes.length; i += 1) {
		const k = indexes[i];
		const key = prefix * 256 + k;
		const known = table.get(key);
		if (known !== undefined) {
			prefix = known;
			continue;
		}
		emit(prefix);
		table.set(key, next);
		next += 1;
		// The decoder adds its entry one code later, so widen one code later.
		if (next === 2 ** codeSize + 1 && codeSize < 12) {
			codeSize += 1;
		}
		if (next === MAX_CODES) {
			emit(clear);
			table = new Map();
			codeSize = MIN_CODE_SIZE + 1;
			next = end + 1;
		}
		prefix = k;
	}
	emit(prefix);
	emit(end);
	if (bitCount > 0) {
		bytes.push(bits % 256);
	}

	const blocks: number[] = [];
	for (let i = 0; i < bytes.length; i += 255) {
		const block = bytes.slice(i, i + 255);
		blocks.push(block.length, ...block);
	}
	blocks.push(0);
	return blocks;
};

const u16 = (n: number) => [n % 256, Math.floor(n / 256)];

/** The box of cells that differ between two frames, or null if none do. */
const changedBox = (W: number, H: number, a: Uint8Array, b: Uint8Array) => {
	let x0 = W;
	let y0 = H;
	let x1 = -1;
	let y1 = -1;
	for (let y = 0; y < H; y += 1) {
		for (let x = 0; x < W; x += 1) {
			if (a[y * W + x] !== b[y * W + x]) {
				x0 = Math.min(x0, x);
				x1 = Math.max(x1, x);
				y0 = Math.min(y0, y);
				y1 = Math.max(y1, y);
			}
		}
	}
	return x1 < 0 ? null : { x0, y0, x1, y1 };
};

/** One GIF image: the box of `cells` scaled up, unchanged cells transparent. */
const image = (
	scene: Scene,
	cells: Uint8Array,
	before: Uint8Array | null
): number[] => {
	const { width: W, height: H, scale } = scene;
	const box = before
		? (changedBox(W, H, before, cells) ?? { x0: 0, y0: 0, x1: 0, y1: 0 })
		: { x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
	const bw = box.x1 - box.x0 + 1;
	const bh = box.y1 - box.y0 + 1;
	const pixels = new Uint8Array(bw * scale * bh * scale);
	let i = 0;
	for (let y = box.y0; y <= box.y1; y += 1) {
		const row: number[] = [];
		for (let x = box.x0; x <= box.x1; x += 1) {
			const c = cells[y * W + x];
			const index = before && before[y * W + x] === c ? UNCHANGED : c;
			for (let s = 0; s < scale; s += 1) {
				row.push(index);
			}
		}
		for (let s = 0; s < scale; s += 1) {
			pixels.set(row, i);
			i += row.length;
		}
	}
	return [
		// Graphic control: keep the previous frame, transparent index, delay.
		0x21,
		0xf9,
		4,
		DISPOSE_KEEP_TRANSPARENT,
		...u16(scene.delay),
		UNCHANGED,
		0,
		// Image descriptor, no local palette.
		0x2c,
		...u16(box.x0 * scale),
		...u16(box.y0 * scale),
		...u16(bw * scale),
		...u16(bh * scale),
		0,
		MIN_CODE_SIZE,
		...lzw(pixels),
	];
};

const gif = (scene: Scene): Uint8Array => {
	const out: number[] = [
		...new TextEncoder().encode("GIF89a"),
		...u16(scene.width * scene.scale),
		...u16(scene.height * scene.scale),
		// Global palette of 4 colours, 8 bits per channel.
		0xf1,
		PAPER_INDEX,
		0,
		...PAPER,
		...INK,
		...PAPER,
		...PAPER,
		// Loop forever.
		0x21,
		0xff,
		11,
		...new TextEncoder().encode("NETSCAPE2.0"),
		3,
		1,
		0,
		0,
		0,
	];
	let before: Uint8Array | null = null;
	for (let i = 0; i < scene.frames; i += 1) {
		const cells = draw(scene, scene.time(i));
		out.push(...image(scene, cells, before));
		before = cells;
	}
	out.push(0x3b);
	return Uint8Array.from(out);
};

/** Time between frames on the site: about 14 a second. */
const FRAME_MS = 70;

/**
 * One turn of the globe in 120 frames, with the satellite going round once,
 * so the loop has no seam but the drifting clouds.
 */
const GLOBE_FRAMES = 120;
const ORBIT_MS = (2 * Math.PI) / SATELLITE_PER_MS;
let globeSpin = 0;
const globe: Scene = {
	name: "globe",
	frame: globeFrames(() => globeSpin),
	width: 190,
	height: 190,
	scale: 2,
	frames: GLOBE_FRAMES,
	time: (i) => {
		const turned = (i / GLOBE_FRAMES) * 2 * Math.PI;
		const t = 100 + (i / GLOBE_FRAMES) * ORBIT_MS;
		// Make up the rest of the turn the clock doesn't give.
		globeSpin = -(turned - (t - 100) * GLOBE_TURN_PER_MS);
		return t;
	},
	delay: 7,
};

const DATA_CENTRE_FRAMES = 90;
const dataCentre: Scene = {
	name: "data-centre",
	frame: plant,
	width: 220,
	height: 95,
	scale: 4,
	frames: DATA_CENTRE_FRAMES,
	time: (i) => 100 + i * FRAME_MS,
	delay: 7,
};

const HILLS_FRAMES = Math.round(HILLS_LOOP_MS / FRAME_MS);
const windHills: Scene = {
	name: "wind-turbines",
	frame: hills,
	width: 220,
	height: 75,
	scale: 4,
	frames: HILLS_FRAMES,
	time: (i) => (i / HILLS_FRAMES) * HILLS_LOOP_MS,
	delay: 7,
};

const outDir = new URL("../.github/readme/", import.meta.url);
await mkdir(outDir, { recursive: true });
// One at a time: the globe's frames share `globeSpin`.
const files = [globe, dataCentre, windHills].map((scene) => ({
	name: scene.name,
	data: gif(scene),
}));
await Promise.all(
	files.map(async ({ name, data }) => {
		await writeFile(new URL(`${name}.gif`, outDir), data);
		console.log(
			`readme-art: .github/readme/${name}.gif (${Math.round(data.length / 1024)} KB)`
		);
	})
);
