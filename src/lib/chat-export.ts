/**
 * Parses ChatGPT and Claude data exports in the browser. Only per-day counts
 * leave this module; message text never gets sent to the server.
 */
import { strFromU8, unzipSync } from "fflate";
import type { InteractionKind } from "./impact";
import { IMPORT_KIND } from "./impact";
import { kindForModel, normaliseModelId } from "./models";

export type Provider = "chatgpt" | "claude";

export interface ParsedDay {
	count: number;
	date: string;
	kind: InteractionKind;
	/** Normalised model id, when the export says which model replied */
	model: string | null;
}

export interface ParsedExport {
	conversations: number;
	days: ParsedDay[];
	provider: Provider;
}

const CONVERSATIONS_FILE = /(?:^|\/)conversations(?:-\d+)?\.json$/u;

export async function parseExportFile(file: File): Promise<ParsedExport> {
	const bytes = new Uint8Array(await file.arrayBuffer());
	const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;

	const jsonTexts: string[] = [];
	if (isZip) {
		const files = unzipSync(bytes, {
			filter: (f) => CONVERSATIONS_FILE.test(f.name),
		});
		for (const content of Object.values(files)) {
			jsonTexts.push(strFromU8(content));
		}
		if (jsonTexts.length === 0) {
			throw new Error("No conversations.json found in this zip.");
		}
	} else {
		jsonTexts.push(strFromU8(bytes));
	}

	const conversations: unknown[] = [];
	for (const text of jsonTexts) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch (error) {
			throw new Error("This file is not valid JSON.", { cause: error });
		}
		if (!Array.isArray(parsed)) {
			throw new Error("Expected a list of conversations.");
		}
		conversations.push(...parsed);
	}

	return parseConversations(conversations);
}

export function parseConversations(conversations: unknown[]): ParsedExport {
	const first = conversations.find((c) => c && typeof c === "object") as
		| Record<string, unknown>
		| undefined;
	if (!first) {
		throw new Error("This export has no conversations.");
	}

	if ("mapping" in first) {
		return parseChatGpt(conversations);
	}
	if ("chat_messages" in first) {
		return parseClaude(conversations);
	}
	throw new Error(
		"Unrecognised format. Upload the conversations.json (or the zip) from a ChatGPT or Claude data export."
	);
}

class DayCounter {
	private readonly counts = new Map<string, ParsedDay>();
	add(date: string, kind: InteractionKind, model: string | null, n = 1) {
		const key = `${date}|${kind}|${model ?? ""}`;
		const day = this.counts.get(key) ?? { date, kind, model, count: 0 };
		day.count += n;
		this.counts.set(key, day);
	}
	toDays(): ParsedDay[] {
		return [...this.counts.values()];
	}
}

/** The model id and the kind its text replies count as. */
function textReply(rawModel: unknown): {
	kind: InteractionKind;
	model: string | null;
} {
	if (typeof rawModel !== "string" || rawModel.trim() === "") {
		return { kind: IMPORT_KIND, model: null };
	}
	const model = normaliseModelId(rawModel);
	// "auto" means ChatGPT picked; the export does not say which model it was
	if (model === "" || model === "auto") {
		return { kind: IMPORT_KIND, model: null };
	}
	return { kind: kindForModel(model), model };
}

function isoDate(value: unknown): string | null {
	let d: Date | null = null;
	if (typeof value === "number" && Number.isFinite(value)) {
		d = new Date(value < 1e12 ? value * 1000 : value);
	} else if (typeof value === "string") {
		d = new Date(value);
	}
	if (!d || Number.isNaN(d.getTime())) {
		return null;
	}
	return d.toISOString().slice(0, 10);
}

type ChatGptMessage = NonNullable<ChatGptNode["message"]>;

interface ChatGptNode {
	message?: {
		author?: { role?: string };
		create_time?: number | null;
		content?: { content_type?: string; parts?: unknown[] };
		metadata?: { model_slug?: unknown; default_model_slug?: unknown };
	} | null;
}

const isImagePart = (part: unknown): boolean =>
	typeof part === "object" &&
	part !== null &&
	(part as { content_type?: string }).content_type === "image_asset_pointer";

const hasText = (parts: unknown[]): boolean =>
	parts.some((p) => typeof p === "string" && p.trim().length > 0);

/** Counts one ChatGPT message: a generated image or a text reply. */
function countChatGptMessage(
	counter: DayCounter,
	msg: ChatGptMessage,
	date: string
) {
	const role = msg.author?.role;
	const parts = msg.content?.parts ?? [];
	const images = parts.filter(isImagePart).length;

	if (role === "tool" && images > 0) {
		counter.add(date, "image", null, images);
		return;
	}
	const isTextReply =
		role === "assistant" && msg.content?.content_type === "text";
	if (isTextReply && hasText(parts)) {
		const { kind, model } = textReply(
			msg.metadata?.model_slug ?? msg.metadata?.default_model_slug
		);
		counter.add(date, kind, model);
	}
}

function parseChatGpt(conversations: unknown[]): ParsedExport {
	const counter = new DayCounter();
	for (const raw of conversations) {
		const conv = raw as {
			create_time?: number;
			mapping?: Record<string, ChatGptNode>;
		};
		const fallback = isoDate(conv.create_time);
		for (const node of Object.values(conv.mapping ?? {})) {
			const msg = node?.message;
			const date = msg ? (isoDate(msg.create_time) ?? fallback) : null;
			if (msg && date) {
				countChatGptMessage(counter, msg, date);
			}
		}
	}
	return {
		provider: "chatgpt",
		conversations: conversations.length,
		days: counter.toDays(),
	};
}

function parseClaude(conversations: unknown[]): ParsedExport {
	const counter = new DayCounter();
	for (const raw of conversations) {
		const conv = raw as {
			created_at?: string;
			model?: unknown;
			chat_messages?: {
				sender?: string;
				created_at?: string;
				model?: unknown;
			}[];
		};
		const fallback = isoDate(conv.created_at);
		for (const msg of conv.chat_messages ?? []) {
			if (msg.sender !== "assistant") {
				continue;
			}
			const date = isoDate(msg.created_at) ?? fallback;
			if (date) {
				// Claude exports usually leave the model out; use it when present
				const { kind, model } = textReply(msg.model ?? conv.model);
				counter.add(date, kind, model);
			}
		}
	}
	return {
		provider: "claude",
		conversations: conversations.length,
		days: counter.toDays(),
	};
}
