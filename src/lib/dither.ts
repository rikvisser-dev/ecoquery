/**
 * 1-bit ordered dithering. A scene is a function that, for one frame, returns
 * how much ink (0..1) each pixel of a low-resolution canvas should carry. The
 * 8x8 Bayer matrix turns that into ink-or-no-ink.
 */

/** Bayer thresholds, 0..1 */
export const BAYER8 = [
	0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
	14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
	51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
	61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

/** For one frame: W and H are the canvas size in cells, t is milliseconds. */
export type Frame = (
	W: number,
	H: number,
	t: number
) => (x: number, y: number) => number;

export function hash(x: number, y: number, z: number): number {
	// biome-ignore lint/suspicious/noBitwiseOperators: 32-bit integer hash
	let n = (x * 374_761_393 + y * 668_265_263 + z * 1_274_126_177) | 0;
	// biome-ignore lint/suspicious/noBitwiseOperators: 32-bit integer hash
	n = Math.imul(n ^ (n >>> 13), 1_274_126_177);
	// biome-ignore lint/suspicious/noBitwiseOperators: 32-bit integer hash
	return ((n ^ (n >>> 16)) >>> 0) / 4_294_967_296;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth value noise, 0..1 */
export function noise(x: number, y: number, z: number): number {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const zi = Math.floor(z);
	let u = x - xi;
	let v = y - yi;
	let w = z - zi;
	u = u * u * (3 - 2 * u);
	v = v * v * (3 - 2 * v);
	w = w * w * (3 - 2 * w);
	return lerp(
		lerp(
			lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), u),
			lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u),
			v
		),
		lerp(
			lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u),
			lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u),
			v
		),
		w
	);
}

/** Three octaves of noise, 0..1 */
export function fbm(x: number, y: number, z: number): number {
	return (
		noise(x, y, z) * 0.55 +
		noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 +
		noise(x * 4.3, y * 4.3, z * 4.3) * 0.15
	);
}

/**
 * Whether fbm(x, y, z) > threshold, for the same answer at less cost. Noise is
 * below 1, so after each octave the ones left can add less than their weights;
 * once the sum is past the threshold, or can no longer reach it, they are
 * skipped. The sums are formed in fbm's order, so they round the same way.
 */
export function fbmAbove(
	x: number,
	y: number,
	z: number,
	threshold: number
): boolean {
	const first = noise(x, y, z) * 0.55;
	if (first + 0.45 <= threshold) {
		return false;
	}
	const second = first + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3;
	if (second > threshold) {
		return true;
	}
	if (second + 0.15 <= threshold) {
		return false;
	}
	return second + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15 > threshold;
}
