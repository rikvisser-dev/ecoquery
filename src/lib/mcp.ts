/**
 * A small Model Context Protocol server over Streamable HTTP, stateless and
 * JSON-only: each POST carries one JSON-RPC message and gets one JSON reply,
 * with no session and no server-sent events. That is all its tools need.
 *
 * The protocol work lives here, without Cloudflare imports, so it can be
 * tested in Node. The data work is passed in as `McpTools`.
 */
import { ZodError } from "zod";

import { agentLogSchema, describeKinds, footprintSchema } from "./agent-log";
import { CLI_PACKAGE } from "./site";
import type { ExportFormat } from "./usage-export";
import { exportToolSchema, MAX_TOOL_ENTRIES } from "./usage-export";

export const SERVER_INFO = { name: "ecoquery", version: "1.1.0" } as const;

/** Newest first. A client asking for one of these gets it back. */
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `EcoQuery keeps a log of AI usage and estimates its energy, carbon and water footprint.
Call log_usage once at the end of every task or reply you finish for the user, with count 1 and your exact model id. Leave kind out unless you know better: a text model's agent turn counts as a long or reasoning prompt. Add a short note only if the user wants one; never put the user's content in it.
Call get_footprint when the user asks what their AI use has cost, and export_usage when they want the logged usage itself, entry by entry.
To import a ChatGPT or Claude data export, call import_chat_export if you have it (the local ecoquery server adds it), or else run \`npx -y ${CLI_PACKAGE} import <file>\`. Both count responses on this computer and send only the counts. Never open the export yourself: it holds the user's conversations.`;

const ERROR = {
	parse: -32_700,
	invalidRequest: -32_600,
	methodNotFound: -32_601,
	invalidParams: -32_602,
} as const;

export interface McpTools {
	/** A summary line, then the data */
	export: (input: {
		format: ExportFormat;
		from?: string;
		to?: string;
	}) => Promise<[string, string]>;
	footprint: (input: { days: number }) => Promise<string>;
	log: (input: unknown) => Promise<string>;
}

/** One tool call, as told to an McpObserver. */
export interface ToolCallReport {
	durationMs: number;
	/** Set when the tool failed: what it threw, and the message the agent got back. */
	failure?: { error: unknown; message: string };
	name: string;
}

/**
 * Hears what the server did with each message, for analytics. Told only what
 * happened, never the tools' arguments or results, which hold the user's data.
 */
export interface McpObserver {
	calledTool?: (call: ToolCallReport) => void;
	/** A call to a tool this server doesn't have. */
	calledUnknownTool?: (name: string) => void;
	/** An initialize handshake: the client as it named itself, and the version agreed on. */
	initialized?: (handshake: {
		client: { name?: string; version?: string };
		protocolVersion: string;
	}) => void;
	listedTools?: (names: string[]) => void;
}

const TOOLS = [
	{
		name: "log_usage",
		title: "Log AI usage",
		description:
			"Record AI usage in the user's EcoQuery log and get its estimated energy, carbon and water back. Call once per finished task or reply.",
		inputSchema: {
			type: "object",
			properties: {
				count: {
					type: "integer",
					minimum: 1,
					maximum: 1000,
					description: "How many prompts, images or videos. Usually 1.",
				},
				model: {
					type: "string",
					description:
						"The model that did the work, as its id, e.g. claude-opus-4-5 or gpt-5.",
				},
				kind: {
					type: "string",
					enum: agentLogSchema.shape.kind.unwrap().options,
					description:
						"Leave out to let EcoQuery choose. See list_kinds for what each one means.",
				},
				tool: {
					type: "string",
					description:
						"The app or agent, e.g. Claude Code, Cursor or Codex. Defaults to AI agent.",
				},
				date: {
					type: "string",
					description: "YYYY-MM-DD. Defaults to today (UTC).",
				},
				note: {
					type: "string",
					maxLength: 200,
					description:
						"Optional, short and free of the user's content, e.g. 'refactor'.",
				},
			},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: false, idempotentHint: false },
	},
	{
		name: "get_footprint",
		title: "Get AI footprint",
		description:
			"Summarise the user's logged AI usage and its estimated energy, carbon and water over recent days.",
		inputSchema: {
			type: "object",
			properties: {
				days: {
					type: "integer",
					minimum: 1,
					maximum: 366,
					description: "How many days back, today included. Defaults to 30.",
				},
			},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true },
	},
	{
		name: "export_usage",
		title: "Export AI usage",
		description: `The user's logged and imported AI usage, entry by entry, with each entry's estimated energy: for a table, a file or your own analysis. Holds the newest ${MAX_TOOL_ENTRIES.toLocaleString("en")} entries at most; the summary says how to get older ones.`,
		inputSchema: {
			type: "object",
			properties: {
				from: {
					type: "string",
					description: "YYYY-MM-DD. Only entries on or after this day.",
				},
				to: {
					type: "string",
					description: "YYYY-MM-DD. Only entries on or before this day.",
				},
				format: {
					type: "string",
					enum: ["csv", "json"],
					description:
						"csv, the default, has a row per entry. json also holds the user's chat imports and settings.",
				},
			},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true },
	},
	{
		name: "list_kinds",
		title: "List usage kinds",
		description:
			"The kinds of AI usage EcoQuery estimates, with energy per use.",
		inputSchema: {
			type: "object",
			properties: {},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true },
	},
] as const;

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
	id?: JsonRpcId;
	jsonrpc: "2.0";
	method: string;
	params?: Record<string, unknown>;
}

export type JsonRpcResponse =
	| { id: JsonRpcId; jsonrpc: "2.0"; result: unknown }
	| {
			error: { code: number; message: string };
			id: JsonRpcId;
			jsonrpc: "2.0";
	  };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isRequest = (value: unknown): value is JsonRpcRequest =>
	isObject(value) &&
	value.jsonrpc === "2.0" &&
	typeof value.method === "string" &&
	(value.params === undefined || isObject(value.params));

const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({
	jsonrpc: "2.0",
	id,
	result,
});

const fail = (
	id: JsonRpcId,
	code: number,
	message: string
): JsonRpcResponse => ({
	jsonrpc: "2.0",
	id,
	error: { code, message },
});

const text = (body: string | string[], isError = false) => ({
	content: (Array.isArray(body) ? body : [body]).map((t) => ({
		type: "text",
		text: t,
	})),
	isError,
});

/** A readable message for bad tool arguments, for the agent to correct. */
const errorText = (error: unknown): string => {
	if (error instanceof ZodError) {
		return error.issues
			.map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
			.join("; ");
	}
	return error instanceof Error ? error.message : "Something went wrong.";
};

type ToolRunner = (
	tools: McpTools,
	args: unknown
) => Promise<string | string[]>;

/** Each tool's work. Throws for bad arguments, like the tools themselves. */
const RUNNERS = new Map<string, ToolRunner>([
	["log_usage", async (tools, args) => await tools.log(args)],
	[
		"get_footprint",
		async (tools, args) => await tools.footprint(footprintSchema.parse(args)),
	],
	[
		"export_usage",
		async (tools, args) => await tools.export(exportToolSchema.parse(args)),
	],
	["list_kinds", () => Promise.resolve(describeKinds())],
]);

/** Runs a tool. Returns null for one this server doesn't have. */
const callTool = async (
	tools: McpTools,
	name: unknown,
	args: unknown,
	observer: McpObserver
): Promise<ReturnType<typeof text> | null> => {
	if (typeof name !== "string") {
		return null;
	}
	const run = RUNNERS.get(name);
	if (!run) {
		observer.calledUnknownTool?.(name);
		return null;
	}
	const start = Date.now();
	try {
		const result = text(await run(tools, args ?? {}));
		observer.calledTool?.({ name, durationMs: Date.now() - start });
		return result;
	} catch (error) {
		// Tool errors go back as results, so the agent can read and fix them.
		const message = errorText(error);
		observer.calledTool?.({
			name,
			durationMs: Date.now() - start,
			failure: { error, message },
		});
		return text(message, true);
	}
};

/** A string from the client, or undefined for anything else. */
const stringOrUndefined = (value: unknown): string | undefined =>
	typeof value === "string" ? value : undefined;

const initialize = (
	params: Record<string, unknown> | undefined,
	observer: McpObserver
) => {
	const asked = params?.protocolVersion;
	const protocolVersion =
		typeof asked === "string" && SUPPORTED_VERSIONS.includes(asked)
			? asked
			: SUPPORTED_VERSIONS[0];
	const clientInfo = isObject(params?.clientInfo) ? params.clientInfo : {};
	observer.initialized?.({
		client: {
			name: stringOrUndefined(clientInfo.name),
			version: stringOrUndefined(clientInfo.version),
		},
		protocolVersion,
	});
	return {
		protocolVersion,
		capabilities: { tools: { listChanged: false } },
		serverInfo: SERVER_INFO,
		instructions: INSTRUCTIONS,
	};
};

/**
 * Handles one parsed JSON-RPC message. Returns null for notifications and
 * responses, which get no reply.
 */
export const handleMcpMessage = async (
	message: unknown,
	tools: McpTools,
	observer: McpObserver = {}
): Promise<JsonRpcResponse | null> => {
	if (!isRequest(message)) {
		const isClientResponse =
			isObject(message) && ("result" in message || "error" in message);
		return isClientResponse
			? null
			: fail(null, ERROR.invalidRequest, "Invalid JSON-RPC request.");
	}
	const { id, method, params } = message;
	if (id === undefined) {
		return null;
	}
	if (method === "initialize") {
		return ok(id, initialize(params, observer));
	}
	if (method === "ping") {
		return ok(id, {});
	}
	if (method === "tools/list") {
		observer.listedTools?.(TOOLS.map((tool) => tool.name));
		return ok(id, { tools: TOOLS });
	}
	if (method === "tools/call") {
		const result = await callTool(
			tools,
			params?.name,
			params?.arguments,
			observer
		);
		return result
			? ok(id, result)
			: fail(id, ERROR.invalidParams, `Unknown tool: ${String(params?.name)}`);
	}
	return fail(id, ERROR.methodNotFound, `Method not found: ${method}`);
};

/** Parses a request body; returns the JSON-RPC error to send if it isn't JSON. */
export const parseMcpBody = (
	body: string
): { message: unknown } | { error: JsonRpcResponse } => {
	try {
		return { message: JSON.parse(body) };
	} catch {
		return { error: fail(null, ERROR.parse, "Body is not valid JSON.") };
	}
};
