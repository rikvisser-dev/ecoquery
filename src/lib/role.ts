/**
 * What someone mainly uses AI for. The insights (insights.ts) word their
 * advice for it: a developer and an illustrator cut their footprint in
 * different ways, even when the arithmetic is the same.
 *
 * People can say it themselves on the Insights page. Until they do, it is
 * worked out from what they log, and the page says which and why.
 */

export const ROLES = {
	coding: {
		label: "Software development",
		description: "Coding agents and assistants",
	},
	writing: {
		label: "Writing and office work",
		description: "Email, documents, summaries",
	},
	research: {
		label: "Research and study",
		description: "Deep research, long documents",
	},
	creative: {
		label: "Images and video",
		description: "Design, marketing, content",
	},
	everyday: {
		label: "Everyday questions",
		description: "Quick answers and planning",
	},
} as const satisfies Record<string, { description: string; label: string }>;

export type Role = keyof typeof ROLES;

/** A role this model knows. Own keys only, so "toString" isn't one. */
export const isRole = (key: string): key is Role => Object.hasOwn(ROLES, key);

export const ROLE_KEYS = Object.keys(ROLES).filter(isRole);

/** Usage of one kind, with how much of it agents logged. */
export interface MixRow {
	/** The part of `count` that agents logged */
	agentCount: number;
	count: number;
	energyWh: number;
	kind: string;
}

/** Shares of someone's energy, 0 to 1 each, adding up to 1. */
export interface UsageMix {
	/** Text turns logged by agents */
	agents: number;
	/** Short and standard prompts typed into a chat */
	chat: number;
	/** Images and video, whoever logged them */
	media: number;
	/** Long or reasoning prompts typed into a chat */
	reasoning: number;
}

type MixPart = keyof UsageMix;

const MEDIA_KINDS = new Set(["image", "video"]);
const REASONING_KIND = "text-reasoning";

const NO_USAGE: UsageMix = { agents: 0, chat: 0, media: 0, reasoning: 0 };

/** Where the energy goes. All zeros when nothing is logged. */
export const usageMix = (rows: readonly MixRow[]): UsageMix => {
	const wh = { ...NO_USAGE };
	for (const row of rows) {
		if (row.count > 0) {
			if (MEDIA_KINDS.has(row.kind)) {
				wh.media += row.energyWh;
			} else {
				// One kind has one energy per use, so the split follows the counts
				const byAgents = row.energyWh * (row.agentCount / row.count);
				const typed = row.kind === REASONING_KIND ? "reasoning" : "chat";
				wh.agents += byAgents;
				wh[typed] += row.energyWh - byAgents;
			}
		}
	}
	const total = wh.agents + wh.chat + wh.media + wh.reasoning;
	if (total <= 0) {
		return NO_USAGE;
	}
	return {
		agents: wh.agents / total,
		chat: wh.chat / total,
		media: wh.media / total,
		reasoning: wh.reasoning / total,
	};
};

/** The role each part of the mix points to, and what to call that part. */
const MIX_ROLE: Record<MixPart, { role: Role; what: string }> = {
	agents: { role: "coding", what: "agent turns" },
	media: { role: "creative", what: "images and video" },
	reasoning: { role: "research", what: "long and reasoning prompts" },
	chat: { role: "everyday", what: "short and standard chat prompts" },
};

/** Checked in this order, so a tie goes to the heavier kind of use. */
const MIX_PARTS: readonly MixPart[] = ["agents", "media", "reasoning", "chat"];

export interface RoleGuess {
	role: Role;
	/** Share of energy behind the guess, 0 to 1 */
	share: number;
	/** The kind of use behind it, e.g. "agent turns" */
	what: string;
}

/**
 * The role someone's usage points to: the one behind the largest part of
 * their energy. Null when nothing is logged.
 */
export const guessRole = (mix: UsageMix): RoleGuess | null => {
	let top: MixPart | null = null;
	for (const part of MIX_PARTS) {
		if (mix[part] > (top === null ? 0 : mix[top])) {
			top = part;
		}
	}
	return top === null ? null : { ...MIX_ROLE[top], share: mix[top] };
};

/** Below this share a part would show as 0%, so it is left out. */
const SMALLEST_SHARE_SHOWN = 0.005;

/** The parts of a mix worth showing, largest first. */
export const mixParts = (mix: UsageMix): { share: number; what: string }[] => {
	const shown = MIX_PARTS.filter((part) => mix[part] >= SMALLEST_SHARE_SHOWN);
	const parts = shown.map((part) => ({
		share: mix[part],
		what: MIX_ROLE[part].what,
	}));
	parts.sort((a, b) => b.share - a.share);
	return parts;
};

/** What advice falls back on when there is neither a choice nor usage. */
export const DEFAULT_ROLE: Role = "everyday";

export interface RoleInUse {
	/** Set when the role was worked out from usage rather than chosen */
	guess: RoleGuess | null;
	role: Role;
}

/** The role advice is written for: the user's choice, else their usage's. */
export const roleInUse = (
	chosen: string | null | undefined,
	mix: UsageMix
): RoleInUse => {
	if (chosen && isRole(chosen)) {
		return { role: chosen, guess: null };
	}
	const guess = guessRole(mix);
	return { role: guess?.role ?? DEFAULT_ROLE, guess };
};
