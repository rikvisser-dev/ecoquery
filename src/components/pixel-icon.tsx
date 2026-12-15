/** Small 1-bit icons, drawn from text: '#' is ink. */
const ICONS = {
	bolt: [
		"...##..",
		"..##...",
		".##....",
		".#####.",
		"....##.",
		"...##..",
		"..##...",
	],
	cloud: [
		".......",
		"...##..",
		".#####.",
		"#######",
		"#######",
		".......",
		".......",
	],
	drop: [
		"...#...",
		"..###..",
		"..###..",
		".#####.",
		".#####.",
		".#####.",
		"..###..",
	],
	"text-short": [
		"...........",
		".#########.",
		"#.........#",
		"#.#####...#",
		"#.........#",
		".###..####.",
		"...#.#.....",
		"...##......",
		"...#.......",
	],
	"text-standard": [
		".#########.",
		"#.........#",
		"#.#######.#",
		"#.........#",
		"#.####....#",
		"#.........#",
		".###..####.",
		"...#.#.....",
		"...##......",
		"...#.......",
	],
	"text-reasoning": [
		".#########.",
		"#.........#",
		"#.........#",
		"#.#..#..#.#",
		"#.........#",
		"#.........#",
		".###..####.",
		"...#.#.....",
		"...##......",
		"...#.......",
	],
	image: [
		"###########",
		"#.........#",
		"#.##......#",
		"#.##...#..#",
		"#.....###.#",
		"#..#.######",
		"#.#########",
		"###########",
	],
	video: [
		"###########",
		"#.#.#.#.#.#",
		"###########",
		"#.........#",
		"#...#.....#",
		"#...###...#",
		"#...#####.#",
		"#...###...#",
		"#...#.....#",
		"#.........#",
		"###########",
	],
} as const;

export type PixelIconName = keyof typeof ICONS;

export function PixelIcon({
	name,
	size = 14,
	className,
}: {
	name: PixelIconName;
	size?: number;
	className?: string;
}) {
	const rows = ICONS[name];
	const w = rows[0].length;
	const h = rows.length;
	const s = Math.max(w, h);
	let d = "";
	rows.forEach((row, y) => {
		for (let x = 0; x < row.length; x += 1) {
			if (row[x] === "#") {
				d += `M${x + (s - w) / 2} ${y + (s - h) / 2}h1v1h-1z`;
			}
		}
	});
	return (
		<svg
			aria-hidden="true"
			className={className}
			height={size}
			shapeRendering="crispEdges"
			style={{ flex: "none" }}
			viewBox={`0 0 ${s} ${s}`}
			width={size}
		>
			<path d={d} fill="currentColor" />
		</svg>
	);
}
