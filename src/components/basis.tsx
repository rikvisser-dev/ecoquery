import { record } from "#/data";

// Cuts a publisher name before its first bracket, comma or slash.
const PUBLISHER_SEPARATOR = /[(,/]/u;

/** Links to the documents behind a figure, from its dataset record ids. */
export const Basis = ({ ids }: { ids: readonly string[] }) => {
	const seen = new Set<string>();
	const sources = ids
		.map(record)
		.filter((d) => !seen.has(d.source.url) && seen.add(d.source.url));
	return (
		<span className="data">
			Based on:{" "}
			{sources.map((d, i) => (
				<span key={d.id}>
					{i > 0 && ", "}
					<a
						className="link"
						href={d.source.url}
						rel="noreferrer"
						target="_blank"
					>
						{d.source.publisher.split(PUBLISHER_SEPARATOR)[0].trim()}
					</a>
				</span>
			))}
		</span>
	);
};
