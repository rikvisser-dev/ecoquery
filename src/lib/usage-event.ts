import type { EventProperties } from "#/lib/analytics";
import type { InteractionKind } from "#/lib/impact";
import { modelInfo, normaliseModelId } from "#/lib/models";

/** Tools offered when logging by hand (src/routes/_authed/log.tsx). */
export const LOG_TOOLS = [
	"ChatGPT",
	"Claude",
	"Gemini",
	"Copilot",
	"Perplexity",
	"Midjourney",
	"Other",
] as const;

const KNOWN_TOOLS = new Set<string>(LOG_TOOLS);

/** Where usage came in: the Log page, a chat import or an agent. */
export type UsageSource = "form" | "import" | "agent";

/**
 * What the `usage_logged` event says about one entry. Tools and models
 * outside the site's own lists become "other": agents may send any text
 * there, and analytics never carries text someone or something typed. The
 * note is never sent.
 */
export const usageEventProperties = ({
	source,
	tool,
	kind,
	model,
	count,
}: {
	source: UsageSource;
	tool?: string | null;
	kind: InteractionKind;
	model?: string | null;
	count: number;
}): EventProperties => {
	const known = model ? modelInfo(normaliseModelId(model)) : undefined;
	let modelProperty = "none";
	if (model) {
		modelProperty = known?.id ?? "other";
	}
	let toolProperty = "none";
	if (tool) {
		toolProperty = KNOWN_TOOLS.has(tool) ? tool : "other";
	}
	return {
		source,
		kind,
		count,
		tool: toolProperty,
		model: modelProperty,
	};
};
