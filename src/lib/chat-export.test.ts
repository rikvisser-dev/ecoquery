import { describe, expect, it } from "vitest";

import { parseConversations } from "./chat-export";

const UNRECOGNISED = /Unrecognised/u;
const NO_CONVERSATIONS = /no conversations/u;

const at = (iso: string) => Date.parse(iso) / 1000;

describe("ChatGPT exports", () => {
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

	it("counts assistant replies per day, skips empty ones, and counts images", () => {
		const out = parseConversations(conversations);
		expect(out.provider).toBe("chatgpt");
		expect(out.conversations).toBe(1);
		expect(out.days).toEqual(
			expect.arrayContaining([
				{ date: "2024-10-27", kind: "text-standard", count: 1 },
				{ date: "2024-10-28", kind: "text-standard", count: 1 },
				{ date: "2024-10-28", kind: "image", count: 1 },
			])
		);
		expect(out.days).toHaveLength(3);
	});
});

describe("Claude exports", () => {
	it("counts assistant messages and ignores the human side", () => {
		const out = parseConversations([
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
		expect(out.days).toEqual([
			{ date: "2025-03-01", kind: "text-standard", count: 3 },
		]);
	});
});

describe("unknown files", () => {
	it("explains what went wrong", () => {
		expect(() => parseConversations([{ foo: 1 }])).toThrow(UNRECOGNISED);
		expect(() => parseConversations([])).toThrow(NO_CONVERSATIONS);
	});
});
