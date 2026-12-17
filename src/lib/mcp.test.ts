import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import type { McpObserver, McpTools } from "./mcp";
import { handleMcpMessage, parseMcpBody } from "./mcp";

const tools = (): McpTools => ({
	log: vi.fn<McpTools["log"]>(() => Promise.resolve("Logged.")),
	footprint: vi.fn<McpTools["footprint"]>(({ days }) =>
		Promise.resolve(`Last ${days} days.`)
	),
	export: vi.fn<McpTools["export"]>(() =>
		Promise.resolve(["1 entry.", "date,source\n"])
	),
});

const observer = (): Required<McpObserver> => ({
	initialized: vi.fn<Required<McpObserver>["initialized"]>(),
	listedTools: vi.fn<Required<McpObserver>["listedTools"]>(),
	calledTool: vi.fn<Required<McpObserver>["calledTool"]>(),
	calledUnknownTool: vi.fn<Required<McpObserver>["calledUnknownTool"]>(),
});

const request = (method: string, params?: Record<string, unknown>, id = 1) => ({
	jsonrpc: "2.0" as const,
	id,
	method,
	params,
});

describe(handleMcpMessage, () => {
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
		await expect(
			handleMcpMessage(request("ping"), tools())
		).resolves.toMatchObject({
			result: {},
		});
		await expect(
			handleMcpMessage(
				{ jsonrpc: "2.0", method: "notifications/initialized" },
				tools()
			)
		).resolves.toBeNull();
		await expect(
			handleMcpMessage({ jsonrpc: "2.0", id: 9, result: {} }, tools())
		).resolves.toBeNull();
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
		expect(listed.map((t) => t.name)).toStrictEqual([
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
		// Only the valid range reached the export
		expect(t.export).toHaveBeenCalledExactlyOnceWith(range);
	});

	it("returns tool failures as readable error results", async () => {
		const t = tools();
		vi.spyOn(t, "log").mockRejectedValue(new Error("Too many requests."));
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
		await expect(
			handleMcpMessage(
				request("tools/call", { name: "launch_rockets" }),
				tools()
			)
		).resolves.toMatchObject({ error: { code: -32_602 } });
		await expect(
			handleMcpMessage(request("resources/list"), tools())
		).resolves.toMatchObject({ error: { code: -32_601 } });
		await expect(
			handleMcpMessage({ hello: "world" }, tools())
		).resolves.toMatchObject({
			id: null,
			error: { code: -32_600 },
		});
	});
});

describe("handleMcpMessage's observer", () => {
	it("hears the handshake with the client's name and the agreed version", async () => {
		const o = observer();
		await handleMcpMessage(
			request("initialize", {
				protocolVersion: "1999-01-01",
				clientInfo: { name: "claude-code", version: "2.1.0" },
			}),
			tools(),
			o
		);
		expect(o.initialized).toHaveBeenCalledExactlyOnceWith({
			client: { name: "claude-code", version: "2.1.0" },
			protocolVersion: "2025-06-18",
		});
	});

	it("leaves out client details that aren't strings", async () => {
		const o = observer();
		await handleMcpMessage(
			request("initialize", { clientInfo: { name: 7 } }),
			tools(),
			o
		);
		expect(o.initialized).toHaveBeenCalledWith({
			client: { name: undefined, version: undefined },
			protocolVersion: "2025-06-18",
		});
	});

	it("hears which tools were listed", async () => {
		const o = observer();
		await handleMcpMessage(request("tools/list"), tools(), o);
		expect(o.listedTools).toHaveBeenCalledExactlyOnceWith([
			"log_usage",
			"get_footprint",
			"export_usage",
			"list_kinds",
		]);
	});

	it("hears a tool call by name and duration, without its arguments or result", async () => {
		const o = observer();
		await handleMcpMessage(
			request("tools/call", {
				name: "log_usage",
				arguments: { model: "gpt-5", note: "private" },
			}),
			tools(),
			o
		);
		expect(o.calledTool).toHaveBeenCalledExactlyOnceWith({
			name: "log_usage",
			durationMs: expect.any(Number),
		});
	});

	it("hears a failed call with what was thrown and what the agent was told", async () => {
		const o = observer();
		await handleMcpMessage(
			request("tools/call", { name: "get_footprint", arguments: { days: 0 } }),
			tools(),
			o
		);
		const [[call]] = vi.mocked(o.calledTool).mock.calls;
		expect(call.name).toBe("get_footprint");
		expect(call.failure?.error).toBeInstanceOf(ZodError);
		expect(call.failure?.message).toMatch(/^days: /u);
	});

	it("hears calls to unknown tools, but not calls that name none", async () => {
		const o = observer();
		await handleMcpMessage(
			request("tools/call", { name: "launch_rockets" }),
			tools(),
			o
		);
		await handleMcpMessage(request("tools/call", {}), tools(), o);
		expect(o.calledUnknownTool).toHaveBeenCalledExactlyOnceWith(
			"launch_rockets"
		);
		expect(o.calledTool).not.toHaveBeenCalled();
	});

	it("hears nothing for pings and notifications", async () => {
		const o = observer();
		await handleMcpMessage(request("ping"), tools(), o);
		await handleMcpMessage(
			{ jsonrpc: "2.0", method: "notifications/initialized" },
			tools(),
			o
		);
		for (const hook of Object.values(o)) {
			expect(hook).not.toHaveBeenCalled();
		}
	});
});

describe(parseMcpBody, () => {
	it("parses JSON and reports a parse error otherwise", () => {
		expect(parseMcpBody('{"a":1}')).toStrictEqual({ message: { a: 1 } });
		expect(parseMcpBody("{")).toMatchObject({
			error: { error: { code: -32_700 } },
		});
	});
});
