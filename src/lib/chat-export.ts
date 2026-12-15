/**
 * Parses ChatGPT and Claude data exports in the browser. Only per-day counts
 * leave this module; message text never gets sent to the server.
 */
import { strFromU8, unzipSync } from "fflate";
import type { InteractionKind } from "./impact";
import { IMPORT_KIND } from "./impact";

export type Provider = "chatgpt" | "claude";

export interface ParsedExport {
	conversations: number;
	days: { date: string; kind: InteractionKind; count: number }[];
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
	private readonly counts = new Map<string, number>();
	add(date: string, kind: InteractionKind, n = 1) {
		const key = `${date}|${kind}`;
		this.counts.set(key, (this.counts.get(key) ?? 0) + n);
	}
	toDays() {
		return [...this.counts].map(([key, count]) => {
			const [date, kind] = key.split("|") as [string, InteractionKind];
			return { date, kind, count };
		});
	}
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

interface ChatGptNode {
	message?: {
		author?: { role?: string };
		create_time?: number | null;
		content?: { content_type?: string; parts?: unknown[] };
	} | null;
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
			if (!msg) {
				continue;
			}
			const role = msg.author?.role;
			const date = isoDate(msg.create_time) ?? fallback;
			if (!date) {
				continue;
			}

			const parts = msg.content?.parts ?? [];
			const images = parts.filter(
				(p) =>
					p &&
					typeof p === "object" &&
					(p as { content_type?: string }).content_type ===
						"image_asset_pointer"
			).length;

			if (role === "tool" && images > 0) {
				counter.add(date, "image", images);
			} else if (role === "assistant" && msg.content?.content_type === "text") {
				const hasText = parts.some(
					(p) => typeof p === "string" && p.trim().length > 0
				);
				if (hasText) {
					counter.add(date, IMPORT_KIND);
				}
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
			chat_messages?: { sender?: string; created_at?: string }[];
		};
		const fallback = isoDate(conv.created_at);
		for (const msg of conv.chat_messages ?? []) {
			if (msg.sender !== "assistant") {
				continue;
			}
			const date = isoDate(msg.created_at) ?? fallback;
			if (date) {
				counter.add(date, IMPORT_KIND);
			}
		}
	}
	return {
		provider: "claude",
		conversations: conversations.length,
		days: counter.toDays(),
	};
}
