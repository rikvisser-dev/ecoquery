/**
 * The setup wizard new accounts start in (/welcome,
 * src/routes/_authed/welcome.tsx). Every step can be skipped, and nothing is
 * stored about finishing it: the empty Overview links back to it until the
 * first usage arrives.
 */

/** The numbered steps, in order. */
export const SETUP_STEPS = ["agents", "history", "estimates"] as const;

export type SetupStep = (typeof SETUP_STEPS)[number];

/** Every page of the wizard: the numbered steps, then a summary. */
export type WizardStep = SetupStep | "done";

export const WIZARD_STEPS: readonly WizardStep[] = [...SETUP_STEPS, "done"];

/** The page after this one. The summary is the last. */
export const nextStep = (step: WizardStep): WizardStep =>
	WIZARD_STEPS[WIZARD_STEPS.indexOf(step) + 1] ?? "done";

/** The page before this one, if there is one. */
export const previousStep = (step: WizardStep): WizardStep | undefined =>
	WIZARD_STEPS[WIZARD_STEPS.indexOf(step) - 1];

/** How far an agent has got with a token made for it in the wizard. */
export type AgentProgress = "waiting" | "connected" | "logging";

export interface AgentSignals {
	/** Any request has used the token: `ecoquery login`, an MCP client starting up */
	tokenUsed: boolean;
	/** Interactions logged so far */
	usageCount: number;
	/** Interactions logged when the token was made */
	usageCountAtStart: number;
}

export const agentProgress = ({
	tokenUsed,
	usageCount,
	usageCountAtStart,
}: AgentSignals): AgentProgress => {
	// New usage wins even while the token doesn't show as used yet: its last
	// use is written after the agent's request is answered, in a different
	// database from the usage.
	if (usageCount > usageCountAtStart) {
		return "logging";
	}
	return tokenUsed ? "connected" : "waiting";
};
