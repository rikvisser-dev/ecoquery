import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// biome-ignore lint/correctness/noUndeclaredDependencies: vitest comes from the app's package.json; the published CLI has no dependencies.
import { describe, expect, it } from "vitest";

import {
	countConversations,
	csvRows,
	modelFromTranscript,
	readChatExport,
	withLocalTools,
} from "./ecoquery.mjs";

const line = (value) => JSON.stringify(value);

describe("modelFromTranscript", () => {
	it("finds the last assistant model and drops its date", () => {
		const transcript = [
			line({ type: "user", message: { role: "user", content: "hi" } }),
			line({
				type: "assistant",
				message: { model: "claude-sonnet-4-5-20250929" },
			}),
			line({
				type: "assistant",
				message: { model: "claude-opus-4-5-20251101" },
			}),
			line({ type: "user", message: { content: "tool result" } }),
		].join("\n");
		expect(modelFromTranscript(transcript)).toBe("claude-opus-4-5");
	});

	it("skips synthetic messages and a line cut off at the start", () => {
		const transcript = [
			'stant","message":{"model":"cut-off"}}',
			line({ type: "assistant", message: { model: "claude-haiku-4-5" } }),
			line({ type: "assistant", message: { model: "<synthetic>" } }),
		].join("\n");
		expect(modelFromTranscript(transcript)).toBe("claude-haiku-4-5");
	});

	it("returns null when there is no assistant message", () => {
		expect(modelFromTranscript("")).toBeNull();
		expect(modelFromTranscript(line({ type: "user" }))).toBeNull();
	});
});

describe("version", () => {
	it("matches package.json", async () => {
		const { readFile } = await import("node:fs/promises");
		const pkg = JSON.parse(
			await readFile(new URL("./package.json", import.meta.url), "utf8")
		);
		const source = await readFile(
			new URL("./ecoquery.mjs", import.meta.url),
			"utf8"
		);
		expect(source).toContain(`const VERSION = "${pkg.version}";`);
	});
});

const UNRECOGNISED = /Unrecognised format/u;
const NO_CONVERSATIONS = /no conversations/u;
const NOT_JSON = /isn't valid JSON/u;
const NO_CONVERSATIONS_FILE = /No conversations\.json in this zip/u;
const NO_RESPONSES = /No AI responses/u;
const NOTHING_THERE = /Nothing found at/u;

const at = (iso) => Date.parse(iso) / 1000;

describe("countConversations: ChatGPT exports", () => {
	const conversations = [
		{
			create_time: at("2024-10-27T10:00:00Z"),
			mapping: {
				root: { message: null },
				user: {
					message: {
						author: { role: "user" },
						create_time: at("2024-10-27T10:00:00Z"),
						content: { content_type: "text", parts: ["hi"] },
					},
				},
				reply: {
					message: {
						author: { role: "assistant" },
						create_time: at("2024-10-27T10:00:05Z"),
						content: { content_type: "text", parts: ["hello"] },
					},
				},
				nextDay: {
					message: {
						author: { role: "assistant" },
						create_time: at("2024-10-28T09:00:00Z"),
						content: { content_type: "text", parts: ["again"] },
					},
				},
				empty: {
					message: {
						author: { role: "assistant" },
						create_time: at("2024-10-28T09:00:01Z"),
						content: { content_type: "text", parts: [""] },
					},
				},
				picture: {
					message: {
						author: { role: "tool" },
						create_time: at("2024-10-28T09:01:00Z"),
						content: {
							content_type: "multimodal_text",
							parts: [{ content_type: "image_asset_pointer" }],
						},
					},
				},
			},
		},
	];

	it("counts replies per day, skips empty ones and counts images", () => {
		const out = countConversations(conversations);
		expect(out.provider).toBe("chatgpt");
		expect(out.conversations).toBe(1);
		expect(out.days).toEqual([
			{ date: "2024-10-27", count: 1 },
			{ date: "2024-10-28", count: 1 },
			{ date: "2024-10-28", count: 1, kind: "image" },
		]);
	});

	it("keeps the model each reply names, as written, for the server to sort", () => {
		const reply = (slug) => ({
			message: {
				author: { role: "assistant" },
				create_time: at("2025-06-01T10:00:00Z"),
				content: { content_type: "text", parts: ["reply"] },
				metadata: slug ? { model_slug: slug } : {},
			},
		});
		const out = countConversations([
			{
				mapping: {
					a: reply("o3"),
					b: reply("o3"),
					c: reply(" GPT-4o "),
					d: reply("auto"),
					e: reply(),
				},
			},
		]);
		expect(out.days).toEqual([
			{ date: "2025-06-01", count: 2, model: "o3" },
			{ date: "2025-06-01", count: 1, model: "GPT-4o" },
			{ date: "2025-06-01", count: 1, model: "auto" },
			{ date: "2025-06-01", count: 1 },
		]);
	});

	it("never returns the text of a message", () => {
		const out = countConversations(conversations);
		expect(JSON.stringify(out)).not.toContain("hello");
	});
});

describe("countConversations: Claude exports", () => {
	it("counts assistant messages and ignores the human side", () => {
		const out = countConversations([
			{
				created_at: "2025-03-01T10:00:00Z",
				chat_messages: [
					{ sender: "human", created_at: "2025-03-01T10:00:00Z" },
					{ sender: "assistant", created_at: "2025-03-01T10:00:05Z" },
					{ sender: "assistant", created_at: "2025-03-01T11:00:00Z" },
					{ sender: "assistant" }, // falls back to the conversation date
				],
			},
		]);
		expect(out.provider).toBe("claude");
		expect(out.days).toEqual([{ date: "2025-03-01", count: 3 }]);
	});

	it("uses a conversation's model when the export has one", () => {
		const out = countConversations([
			{
				created_at: "2025-06-01T10:00:00Z",
				model: "claude-haiku",
				chat_messages: [{ sender: "assistant" }],
			},
		]);
		expect(out.days).toEqual([
			{ date: "2025-06-01", count: 1, model: "claude-haiku" },
		]);
	});
});

describe("countConversations: other files", () => {
	it("explains what went wrong", () => {
		expect(() => countConversations([{ foo: 1 }])).toThrow(UNRECOGNISED);
		expect(() => countConversations([])).toThrow(NO_CONVERSATIONS);
	});
});

// Made with Python's zipfile, an independent implementation:
//   export/chat.html and export/conversations.json, deflated
const DEFLATED_ZIP =
	"UEsDBBQAAAAIAA1Ij11l0jdtCwAAAAkAAAAQAAAAZXhwb3J0L2NoYXQuaHRtbLMpsMvItNEvsAMAUEsDBBQAAAAIAA1Ij11GB3GshgAAANIAAAAZAAAAZXhwb3J0L2NvbnZlcnNhdGlvbnMuanNvbnVOywqDQAz8Fcm5B2sppf0VkSXUoAv7YhOhIv57E+u1cwjDZGaYfoN3JRRy4iPBq7k+uqeia9tLAxFL8WlSeQM8biRmnOinLDLnetCag2mAzJ4Fk8Cu8T/Nd3vlJKQ2C5/cyVqOEqGPgHoKVmEVepg9DFYYSXBEOafkkYLjsNg+yDfYDcMXUEsBAhQDFAAAAAgADUiPXWXSN20LAAAACQAAABAAAAAAAAAAAAAAAIABAAAAAGV4cG9ydC9jaGF0Lmh0bWxQSwECFAMUAAAACAANSI9dRgdxrIYAAADSAAAAGQAAAAAAAAAAAAAAgAE5AAAAZXhwb3J0L2NvbnZlcnNhdGlvbnMuanNvblBLBQYAAAAAAgACAIUAAAD2AAAAAAA=";
//   conversations-000.json and conversations-001.json, stored, with a comment
const STORED_ZIP =
	"UEsDBBQAAAAAAA1Ij11GB3Gs0gAAANIAAAAWAAAAY29udmVyc2F0aW9ucy0wMDAuanNvblt7ImNyZWF0ZV90aW1lIjogMTcyOTk5OTIwMCwgIm1hcHBpbmciOiB7ImEiOiB7Im1lc3NhZ2UiOiB7ImF1dGhvciI6IHsicm9sZSI6ICJhc3Npc3RhbnQifSwgImNyZWF0ZV90aW1lIjogMTcyOTk5OTIwNSwgImNvbnRlbnQiOiB7ImNvbnRlbnRfdHlwZSI6ICJ0ZXh0IiwgInBhcnRzIjogWyJoaSJdfSwgIm1ldGFkYXRhIjogeyJtb2RlbF9zbHVnIjogIm8zIn19fX19XVBLAwQUAAAAAAANSI9dRgdxrNIAAADSAAAAFgAAAGNvbnZlcnNhdGlvbnMtMDAxLmpzb25beyJjcmVhdGVfdGltZSI6IDE3Mjk5OTkyMDAsICJtYXBwaW5nIjogeyJhIjogeyJtZXNzYWdlIjogeyJhdXRob3IiOiB7InJvbGUiOiAiYXNzaXN0YW50In0sICJjcmVhdGVfdGltZSI6IDE3Mjk5OTkyMDUsICJjb250ZW50IjogeyJjb250ZW50X3R5cGUiOiAidGV4dCIsICJwYXJ0cyI6IFsiaGkiXX0sICJtZXRhZGF0YSI6IHsibW9kZWxfc2x1ZyI6ICJvMyJ9fX19fV1QSwECFAMUAAAAAAANSI9dRgdxrNIAAADSAAAAFgAAAAAAAAAAAAAAgAEAAAAAY29udmVyc2F0aW9ucy0wMDAuanNvblBLAQIUAxQAAAAAAA1Ij11GB3Gs0gAAANIAAAAWAAAAAAAAAAAAAACAAQYBAABjb252ZXJzYXRpb25zLTAwMS5qc29uUEsFBgAAAAACAAIAiAAAAAwCAAAZAGEgY29tbWVudCBhZnRlciB0aGUgdGFibGU=";
//   users.json and a Claude conversations.json, with every ZIP64 record a
//   multi-GB export has (written by lowering zipfile.ZIP64_LIMIT to 1)
const ZIP64_ZIP =
	"UEsDBC0AAAAIABVIj10pu0wN//////////8KABQAdXNlcnMuanNvbgEAEAACAAAAAAAAAAQAAAAAAAAAi44FAFBLAwQtAAAACAAVSI9dI/lCcf//////////EgAUAGNvbnZlcnNhdGlvbnMuanNvbgEAEAB6AAAAAAAAAFcAAAAAAAAAi65WSi5KTSxJTYlPLFGyUlAyMjAy1TUw1jUwDDE0sDIAoSglHQWl5IzEkvjc1OLixPTUYqDC6Gql4tS8lNQikKbE4uLM4pLEvBKwSgLmmUYp1cbWxgIAUEsBAi0DLQAAAAgAFUiPXSm7TA3//////////woAFAAAAAAAAAAAAIABAAAAAHVzZXJzLmpzb24BABAAAgAAAAAAAAAEAAAAAAAAAFBLAQItAy0AAAAIABVIj10j+UJx//////////8SABwAAAAAAAAAAACAAf////9jb252ZXJzYXRpb25zLmpzb24BABgAegAAAAAAAABXAAAAAAAAAEAAAAAAAAAAUEsGBiwAAAAAAAAALQAtAAAAAAAAAAAAAgAAAAAAAAACAAAAAAAAAKgAAAAAAAAA2wAAAAAAAABQSwYHAAAAAIMBAAAAAAAAAQAAAFBLBQYAAAAAAgACAKgAAADbAAAAAAA=";

const O3_REPLY = { date: "2024-10-27", count: 1, model: "o3" };

describe("readChatExport", () => {
	const dir = mkdtempSync(join(tmpdir(), "ecoquery-test-"));
	const file = (name, content) => {
		const path = join(dir, name);
		writeFileSync(path, content);
		return path;
	};

	it("reads the conversations from a zip and nothing else in it", () => {
		const path = file("chatgpt.zip", Buffer.from(DEFLATED_ZIP, "base64"));
		expect(readChatExport(path)).toEqual({
			provider: "chatgpt",
			conversations: 1,
			days: [O3_REPLY],
			fileName: "chatgpt.zip",
		});
	});

	it("joins an export split over several files", () => {
		const path = file("split.zip", Buffer.from(STORED_ZIP, "base64"));
		const out = readChatExport(path);
		expect(out.conversations).toBe(2);
		expect(out.days).toEqual([{ ...O3_REPLY, count: 2 }]);
	});

	it("reads ZIP64 zips, which exports over 4 GB are", () => {
		const path = file("claude.zip", Buffer.from(ZIP64_ZIP, "base64"));
		expect(readChatExport(path)).toMatchObject({
			provider: "claude",
			days: [{ date: "2025-03-01", count: 1 }],
		});
	});

	it("reads an unzipped folder or its conversations.json", () => {
		const folder = join(dir, "unzipped");
		mkdirSync(folder);
		const conversations = JSON.stringify([
			{
				created_at: "2025-03-01T10:00:00Z",
				chat_messages: [{ sender: "assistant" }],
			},
		]);
		writeFileSync(join(folder, "conversations.json"), `﻿${conversations}`);
		writeFileSync(join(folder, "users.json"), "[]");
		expect(readChatExport(folder)).toMatchObject({
			provider: "claude",
			fileName: "unzipped",
		});
		expect(readChatExport(join(folder, "conversations.json"))).toMatchObject({
			provider: "claude",
			fileName: "conversations.json",
		});
	});

	it("explains files it can't use without quoting them", () => {
		const secret = "my private chat";
		const broken = file("broken.json", `[{"mapping": "${secret}`);
		let message = "";
		try {
			readChatExport(broken);
		} catch (error) {
			({ message } = error);
		}
		expect(message).toMatch(NOT_JSON);
		expect(message).not.toContain(secret);
		expect(() =>
			readChatExport(file("empty.json", '[{"mapping": {}}]'))
		).toThrow(NO_RESPONSES);
		expect(() => readChatExport(join(dir, "missing.zip"))).toThrow(
			NOTHING_THERE
		);
		const notAnExport = Buffer.from(DEFLATED_ZIP, "base64");
		// Rename conversations.json inside the zip, in both of its headers
		const renamed = Buffer.from(
			notAnExport
				.toString("latin1")
				.replaceAll("conversations", "conversatioNs"),
			"latin1"
		);
		expect(() => readChatExport(file("other.zip", renamed))).toThrow(
			NO_CONVERSATIONS_FILE
		);
	});
});

describe("withLocalTools", () => {
	const listReply = (tools) =>
		JSON.stringify({ jsonrpc: "2.0", id: 1, result: { tools } });

	it("adds import_chat_export to the remote server's tools", () => {
		const out = JSON.parse(withLocalTools(listReply([{ name: "log_usage" }])));
		expect(out.result.tools.map((t) => t.name)).toEqual([
			"log_usage",
			"import_chat_export",
		]);
		expect(out.result.tools[1].inputSchema.required).toEqual(["path"]);
	});

	it("leaves other replies alone, and never adds the tool twice", () => {
		const error = JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: 1 } });
		expect(withLocalTools(error)).toBe(error);
		expect(withLocalTools("not json")).toBe("not json");
		const already = listReply([{ name: "import_chat_export" }]);
		expect(withLocalTools(already)).toBe(already);
	});
});

describe("csvRows", () => {
	it("counts entries, even with line breaks inside quoted notes", () => {
		expect(csvRows("date,note\n")).toBe(0);
		expect(csvRows('date,note\n2026-01-01,"two\nlines"\n2026-01-02,\n')).toBe(
			2
		);
	});
});
