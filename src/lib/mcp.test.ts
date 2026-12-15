import { describe, expect, it, vi } from "vitest";
import type { McpTools } from "./mcp";
import { handleMcpMessage, parseMcpBody } from "./mcp";

const tools = (): McpTools => ({
	log: vi.fn(async () => "Logged."),
	footprint: vi.fn(async ({ days }) => `Last ${days} days.`),
	export: vi.fn(
		async (): Promise<[string, string]> => ["1 entry.", "date,source\n"]
	),
});

const request = (method: string, params?: Record<string, unknown>, id = 1) => ({
	jsonrpc: "2.0" as const,
	id,
	method,
	params,
});

describe("handleMcpMessage", () => {
	it("initializes with the client's version when supported", async () => {
		const reply = await handleMcpMessage(
			request("initialize", { protocolVersion: "2025-03-26" }),
			tools()
		);
		expect(reply).toMatchObject({
			id: 1,
			result: {
				protocolVersion: "2025-03-26",
				capabilities: { tools: {} },
				serverInfo: { name: "ecoquery" },
			},
		});
	});

	it("offers its newest version to an unknown one", async () => {
		const reply = await handleMcpMessage(
			request("initialize", { protocolVersion: "1999-01-01" }),
			tools()
		);
		expect(reply).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
	});

	it("answers ping and ignores notifications and client responses", async () => {
		expect(await handleMcpMessage(request("ping"), tools())).toMatchObject({
			result: {},
		});
		expect(
			await handleMcpMessage(
				{ jsonrpc: "2.0", method: "notifications/initialized" },
				tools()
			)
		).toBeNull();
		expect(
			await handleMcpMessage({ jsonrpc: "2.0", id: 9, result: {} }, tools())
		).toBeNull();
	});

	it("tells agents to import exports without opening them", async () => {
		const reply = await handleMcpMessage(request("initialize"), tools());
		const { instructions } = (reply as { result: { instructions: string } })
			.result;
		expect(instructions).toContain("import_chat_export");
		expect(instructions).toContain("@rivi-software/ecoquery import <file>");
		expect(instructions).toContain("Never open the export yourself");
	});

	it("lists its tools with input schemas", async () => {
		const reply = await handleMcpMessage(request("tools/list"), tools());
		const listed = (reply as { result: { tools: { name: string }[] } }).result
			.tools;
		expect(listed.map((t) => t.name)).toEqual([
			"log_usage",
			"get_footprint",
			"export_usage",
			"list_kinds",
		]);
		const kindEnum = (
			listed[0] as unknown as {
				inputSchema: { properties: { kind: { enum: string[] } } };
			}
		).inputSchema.properties.kind.enum;
		expect(kindEnum).toContain("text-reasoning");
	});

	it("calls log_usage with the arguments as given", async () => {
		const t = tools();
		const reply = await handleMcpMessage(
			request("tools/call", {
				name: "log_usage",
				arguments: { model: "gpt-5" },
			}),
			t
		);
		expect(t.log).toHaveBeenCalledWith({ model: "gpt-5" });
		expect(reply).toMatchObject({
			result: { content: [{ type: "text", text: "Logged." }], isError: false },
		});
	});

	it("defaults get_footprint to 30 days and validates days", async () => {
		const t = tools();
		await handleMcpMessage(request("tools/call", { name: "get_footprint" }), t);
		expect(t.footprint).toHaveBeenCalledWith({ days: 30 });
		const bad = await handleMcpMessage(
			request("tools/call", { name: "get_footprint", arguments: { days: 0 } }),
			t
		);
		expect(bad).toMatchObject({ result: { isError: true } });
	});

	it("exports CSV by default, as a summary and the data", async () => {
		const t = tools();
		const reply = await handleMcpMessage(
			request("tools/call", { name: "export_usage" }),
			t
		);
		expect(t.export).toHaveBeenCalledWith({ format: "csv" });
		expect(reply).toMatchObject({
			result: {
				content: [
					{ type: "text", text: "1 entry." },
					{ type: "text", text: "date,source\n" },
				],
				isError: false,
			},
		});
	});

	it("passes export dates and format on, and refuses ones out of order", async () => {
		const t = tools();
		const range = { from: "2026-01-01", to: "2026-03-31", format: "json" };
		await handleMcpMessage(
			request("tools/call", { name: "export_usage", arguments: range }),
			t
		);
		expect(t.export).toHaveBeenCalledWith(range);
		const replies = await Promise.all(
			[
				{ from: "2026-04-01", to: "2026-03-31" },
				{ from: "April" },
				{ format: "xml" },
			].map((bad) =>
				handleMcpMessage(
					request("tools/call", { name: "export_usage", arguments: bad }),
					t
				)
			)
		);
		for (const reply of replies) {
			expect(reply).toMatchObject({ result: { isError: true } });
		}
		expect(t.export).toHaveBeenCalledTimes(1);
	});

	it("returns tool failures as readable error results", async () => {
		const t = tools();
		t.log = vi.fn(() => Promise.reject(new Error("Too many requests.")));
		const reply = await handleMcpMessage(
			request("tools/call", { name: "log_usage", arguments: {} }),
			t
		);
		expect(reply).toMatchObject({
			result: {
				isError: true,
				content: [{ text: "Too many requests." }],
			},
		});
	});

	it("errors on unknown tools, unknown methods and malformed messages", async () => {
		expect(
			await handleMcpMessage(
				request("tools/call", { name: "launch_rockets" }),
				tools()
			)
		).toMatchObject({ error: { code: -32_602 } });
		expect(
			await handleMcpMessage(request("resources/list"), tools())
		).toMatchObject({ error: { code: -32_601 } });
		expect(await handleMcpMessage({ hello: "world" }, tools())).toMatchObject({
			id: null,
			error: { code: -32_600 },
		});
	});
});

describe("parseMcpBody", () => {
	it("parses JSON and reports a parse error otherwise", () => {
		expect(parseMcpBody('{"a":1}')).toEqual({ message: { a: 1 } });
		expect(parseMcpBody("{")).toMatchObject({
			error: { error: { code: -32_700 } },
		});
	});
});
