/**
 * What to do about each insight, worded for what someone mainly uses AI for
 * (role.ts). The insights (insights.ts) work out what a change would save;
 * this says how to make it in that person's kind of work.
 *
 * A step only names a change whose effect the estimates can count (fewer
 * requests, a lighter kind of request), or else says that they can't. Where
 * a step rests on a published finding, `basis` names its dataset records.
 */
import { VIDEO_SCALING_BASIS } from "./impact";
import type { Role } from "./role";

/** The changes insights suggest. */
export type Advice =
	| "agent-questions"
	| "agent-sessions"
	| "ask-once"
	| "image"
	| "reasoning"
	| "standard"
	| "video";

export interface How {
	/** Dataset records the steps rest on */
	basis?: readonly string[];
	steps: readonly string[];
}

const HOW: Record<Advice, Partial<Record<Role, How>> & { default: How }> = {
	reasoning: {
		default: {
			steps: [
				"Make a standard model your default, and switch the thinking mode on for the question that needs it rather than for the whole chat.",
				"Recipes, travel plans, summaries and how-tos rarely need it.",
			],
		},
		coding: {
			steps: [
				"Keep the reasoning model for design decisions and for bugs you can't pin down.",
				"What an error means, a regex, a shell command or how a library call works are standard-model questions.",
			],
		},
		writing: {
			steps: [
				"Drafting, rewording and summarising a few pages rarely need a thinking mode.",
				"Keep it for work that weighs several long documents against each other.",
			],
		},
		research: {
			steps: [
				"Run deep research once per question, with the scope, the period and the sources you trust named up front.",
				"Ask follow-ups about a report in a standard chat instead of starting another run.",
			],
		},
		creative: {
			steps: [
				"Names, captions, briefs and the wording of an image prompt rarely need a thinking mode.",
			],
		},
	},
	standard: {
		default: {
			steps: [
				"Make the small model your default for quick facts, rewording and translation, and step up when an answer falls short.",
			],
		},
		coding: {
			steps: [
				"Commit messages, renaming, boilerplate and explaining one function are small-model work.",
				"Most assistants let you pick the model per chat: keep one set to the small model.",
			],
		},
		writing: {
			steps: [
				"Fixing grammar, changing tone, shortening a paragraph and writing subject lines are small-model work.",
				"Step up to the frontier model for the draft itself, not for each edit of it.",
			],
		},
		research: {
			steps: [
				"Definitions, formatting a citation, translating a passage and quiz questions are small-model work.",
			],
		},
		creative: {
			steps: [
				"Captions, alt text and variations of a line of copy are small-model work.",
			],
		},
	},
	"agent-questions": {
		default: {
			steps: [
				"Keep a chat window open beside your agent for questions that don't need your files.",
				"Put related small requests in one message: three one-line requests are three turns.",
			],
		},
		coding: {
			steps: [
				"Keep a chat tab open beside the agent for questions that don't need your code: what an error means, a command's flags, how a library call works.",
				"Put related small changes in one message: three one-line requests are three turns.",
			],
		},
	},
	"agent-sessions": {
		default: {
			steps: [
				"Start a new session for a new task: each call rereads the conversation so far.",
				"Use subagents for work that really is parallel. Each one reads its own context.",
				"Set the agent to a smaller model for routine work. It should use less per turn, though no published figure lets this page count the difference.",
			],
		},
	},
	"ask-once": {
		default: {
			steps: [
				"Give the context, the format and the length you want in your first message.",
			],
		},
		coding: {
			steps: [
				"Name the files, the test that should pass and what must not change in your first message.",
				"Paste the whole error and what you already tried, so the first answer isn't a question back.",
			],
		},
		writing: {
			steps: [
				"Say who it is for and how long it should be, and paste an example of the tone you want.",
				"Paste the text you mean rather than describing it.",
			],
		},
		research: {
			steps: [
				"State the question, the period and the kinds of source you accept before the run starts.",
			],
		},
		creative: {
			steps: [
				"Write down the subject, the style, the framing and what to leave out before the first generation.",
			],
		},
	},
	image: {
		default: {
			steps: [
				"Describe the subject, style and framing precisely, and ask for one image rather than a set of four.",
			],
		},
		creative: {
			steps: [
				"Collect references and write the brief before you open the tool, then settle the composition one image at a time.",
				"A set of four is four images, whether or not you look at them all.",
			],
		},
	},
	video: {
		default: {
			steps: [
				"Plan the shot in words or with a still image first, then generate once.",
			],
		},
		creative: {
			basis: [VIDEO_SCALING_BASIS],
			steps: [
				"Storyboard with stills, and get them agreed before any clip is generated.",
				"Test the motion at the shortest length and lowest resolution your tool offers: a study of open video models found energy grows with the square of each.",
			],
		},
	},
};

/** How to make a change, for someone in this role. */
export const howFor = (advice: Advice, role: Role): How =>
	HOW[advice][role] ?? HOW[advice].default;
