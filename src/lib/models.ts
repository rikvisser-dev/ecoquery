/**
 * Which model answered, and what that means for the estimate.
 *
 * No source publishes comparable per-model figures for the commercial models
 * people use, so a model does not get its own coefficient. It is sorted into
 * one of the interaction kinds in impact.ts instead (small, standard,
 * reasoning, image, video), and the estimate follows that kind. Where the
 * dataset holds a figure measured or estimated for that model specifically,
 * `basis` points at it, so the site can show it next to the estimate.
 *
 * When a model could sit in two kinds, it goes in the heavier one, in line
 * with the rest of the model.
 */
import type { InteractionKind } from "./impact";

export interface ModelInfo {
	/** Dataset record with a published figure for this model */
	basis?: string;
	id: string;
	kind: InteractionKind;
	label: string;
	/**
	 * A model from the same provider, in a lighter kind, that handles everyday
	 * work. Only a different kind changes the estimate, so only those count.
	 */
	lighter?: string;
	tool: string;
}

/** Models offered when logging by hand, grouped by the tool they come with. */
export const MODELS: readonly ModelInfo[] = [
	{
		id: "gpt-5-mini",
		label: "GPT-5 mini",
		tool: "ChatGPT",
		kind: "text-short",
	},
	{
		id: "gpt-4o-mini",
		label: "GPT-4o mini",
		tool: "ChatGPT",
		kind: "text-short",
	},
	{
		id: "gpt-4o",
		label: "GPT-4o",
		tool: "ChatGPT",
		kind: "text-standard",
		lighter: "gpt-4o-mini",
		basis: "text-inference-jegham-et-al-arxiv-2505-1",
	},
	{
		id: "gpt-4-1",
		label: "GPT-4.1",
		tool: "ChatGPT",
		kind: "text-standard",
		lighter: "gpt-4o-mini",
	},
	{
		id: "gpt-5",
		label: "GPT-5",
		tool: "ChatGPT",
		kind: "text-standard",
		lighter: "gpt-5-mini",
	},
	{
		id: "gpt-5-thinking",
		label: "GPT-5 Thinking",
		tool: "ChatGPT",
		kind: "text-reasoning",
		lighter: "gpt-5",
	},
	{
		id: "o3",
		label: "o3",
		tool: "ChatGPT",
		kind: "text-reasoning",
		lighter: "gpt-4o",
		basis: "text-inference-jegham-et-al-arxiv-2505-3",
	},
	{
		id: "o4-mini",
		label: "o4-mini",
		tool: "ChatGPT",
		kind: "text-reasoning",
		lighter: "gpt-4o",
	},
	{
		id: "research",
		label: "Deep research",
		tool: "ChatGPT",
		kind: "text-reasoning",
		lighter: "gpt-5",
	},
	{
		id: "gpt-image",
		label: "Image generation",
		tool: "ChatGPT",
		kind: "image",
	},
	{
		id: "sora",
		label: "Sora",
		tool: "ChatGPT",
		kind: "video",
		basis: "video-generation-arxiv-4",
	},
	{
		id: "claude-haiku",
		label: "Claude Haiku",
		tool: "Claude",
		kind: "text-short",
	},
	{
		id: "claude-sonnet",
		label: "Claude Sonnet",
		tool: "Claude",
		kind: "text-standard",
		lighter: "claude-haiku",
		basis: "text-inference-jegham-et-al-arxiv-2505-5",
	},
	{
		id: "claude-opus",
		label: "Claude Opus",
		tool: "Claude",
		kind: "text-standard",
		lighter: "claude-haiku",
	},
	{
		id: "claude-thinking",
		label: "Claude with extended thinking",
		tool: "Claude",
		kind: "text-reasoning",
		lighter: "claude-sonnet",
	},
	{
		id: "claude-code",
		label: "Claude Code",
		tool: "Claude",
		kind: "text-reasoning",
		lighter: "claude-sonnet",
	},
	{
		id: "gemini-flash-lite",
		label: "Gemini Flash-Lite",
		tool: "Gemini",
		kind: "text-short",
	},
	{
		id: "gemini-flash",
		label: "Gemini Flash",
		tool: "Gemini",
		kind: "text-standard",
		lighter: "gemini-flash-lite",
		basis: "text-inference-google-1",
	},
	{
		id: "gemini-pro",
		label: "Gemini Pro",
		tool: "Gemini",
		kind: "text-standard",
		lighter: "gemini-flash-lite",
		basis: "text-inference-google-1",
	},
	{
		id: "gemini-deep-think",
		label: "Gemini Deep Think",
		tool: "Gemini",
		kind: "text-reasoning",
		lighter: "gemini-pro",
	},
	{
		id: "veo",
		label: "Veo",
		tool: "Gemini",
		kind: "video",
		basis: "video-generation-arxiv-6",
	},
	{ id: "midjourney", label: "Midjourney", tool: "Midjourney", kind: "image" },
	{
		id: "deepseek-r1",
		label: "DeepSeek-R1",
		tool: "Other",
		kind: "text-reasoning",
		lighter: "deepseek-v3",
		basis: "text-inference-jegham-et-al-arxiv-2505-4",
	},
	{
		id: "deepseek-v3",
		label: "DeepSeek-V3",
		tool: "Other",
		kind: "text-standard",
	},
	{
		id: "llama-8b",
		label: "Llama 8B (small open model)",
		tool: "Other",
		kind: "text-short",
		basis: "text-inference-jegham-et-al-arxiv-2505-6",
	},
];

const BY_ID = new Map(MODELS.map((m) => [m.id, m]));

export const modelsForTool = (tool: string): ModelInfo[] =>
	MODELS.filter((m) => m.tool === tool);

/** Rules for model names found in exports, checked in order. */
const RULES: readonly [RegExp, InteractionKind][] = [
	// Reasoning: o-series, "thinking", "pro" tiers, deep research, R1
	[
		/^o\d|thinking|research|-pro\b|-t-mini|\br1\b|deep-think/u,
		"text-reasoning",
	],
	[/mini|nano|haiku|lite|\b\d{1,2}b\b/u, "text-short"],
];

const SLUG_SEPARATORS = /[\s_.]+/gu;
const SLUG_INVALID = /[^a-z0-9-]/gu;
/** A tag after the name, like Claude Code's "[1m]" for its 1M-token context */
const BRACKETED_SUFFIX = /\s*\[[^\]]*\]$/u;

/** Lower-case, dash-separated and short enough to store. */
export const normaliseModelId = (raw: string): string =>
	raw
		.trim()
		.replace(BRACKETED_SUFFIX, "")
		.toLowerCase()
		.replaceAll(SLUG_SEPARATORS, "-")
		.replaceAll(SLUG_INVALID, "")
		.slice(0, 60);

/**
 * The kind a model's replies belong to. Known models use the catalogue;
 * others are sorted by their name, and anything unrecognised counts as a
 * standard frontier-model reply.
 */
export const kindForModel = (raw: string): InteractionKind => {
	const id = normaliseModelId(raw);
	const known = BY_ID.get(id);
	if (known) {
		return known.kind;
	}
	for (const [pattern, kind] of RULES) {
		if (pattern.test(id)) {
			return kind;
		}
	}
	return "text-standard";
};

const DIGITS = /^\d+$/u;
const VERSION = /^\d+(?:\.\d+)*$/u;

const capitalise = (word: string): string =>
	word.charAt(0).toUpperCase() + word.slice(1);

/** Runs of numbers are one version: ["opus", "4", "5"] becomes ["opus", "4.5"]. */
const joinVersions = (words: string[]): string[] => {
	const out: string[] = [];
	for (const word of words) {
		const last = out.at(-1);
		if (last !== undefined && DIGITS.test(word) && VERSION.test(last)) {
			out[out.length - 1] = `${last}.${word}`;
		} else {
			out.push(word);
		}
	}
	return out;
};

/**
 * A readable name for a stored model id: "gpt-4-5-preview" becomes
 * "GPT-4.5 Preview", "claude-3-opus" becomes "Claude 3 Opus", "claude-opus-4-5" becomes
 * "Claude Opus 4.5".
 */
export const modelLabel = (id: string): string => {
	const known = BY_ID.get(id);
	if (known) {
		return known.label;
	}
	const words = id.split("-").filter(Boolean);
	if (words[0] !== "gpt") {
		return joinVersions(words).map(capitalise).join(" ");
	}
	const rest = words.slice(1);
	const firstWord = rest.findIndex((w) => !DIGITS.test(w));
	const split = firstWord === -1 ? rest.length : firstWord;
	const version = rest.slice(0, split).join(".");
	const suffix = rest.slice(split).map(capitalise).join(" ");
	const head = version ? `GPT-${version}` : "GPT";
	return [head, suffix].filter(Boolean).join(" ");
};

export const modelInfo = (id: string): ModelInfo | undefined => BY_ID.get(id);
