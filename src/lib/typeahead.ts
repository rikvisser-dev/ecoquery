/**
 * Finds the option to jump to when someone types into a closed or open list,
 * the way a native select does. `from` is the option highlighted now (-1 for
 * none). Returns -1 when nothing starts with what was typed.
 *
 * Typing more letters narrows the match and may stay on the current option.
 * Pressing one letter over and over cycles through the options that start
 * with it.
 */
export const findTypeahead = (
	labels: readonly string[],
	typed: string,
	from: number
): number => {
	const query = typed.toLowerCase();
	if (query === "" || labels.length === 0) {
		return -1;
	}
	const cycling = [...query].every((char) => char === query[0]);
	const needle = cycling ? query[0] : query;
	const start = cycling ? from + 1 : Math.max(from, 0);
	for (let offset = 0; offset < labels.length; offset += 1) {
		const index = (start + offset) % labels.length;
		if (labels[index].toLowerCase().startsWith(needle)) {
			return index;
		}
	}
	return -1;
};
