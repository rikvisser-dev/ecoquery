const SPACES = /\s+/u;

/** A word's first character, whole even when it is outside the BMP. */
const firstLetter = (word: string): string => [...word][0] ?? "";

/**
 * Up to two letters standing for an account, as on the header's account
 * button: from the first and last word of the name, else the email.
 */
export const initials = (name: string, email: string): string => {
	const words = name.trim().split(SPACES).filter(Boolean);
	if (words.length === 0) {
		return (firstLetter(email.trim()) || "?").toUpperCase();
	}
	const first = firstLetter(words[0]);
	const last = words.length > 1 ? firstLetter(words.at(-1) ?? "") : "";
	return `${first}${last}`.toUpperCase();
};
