#!/usr/bin/env node
/**
 * ecoquery: log AI usage to EcoQuery from a terminal, a script or an agent.
 * One file, no dependencies, Node 18 or later.
 *
 *   ecoquery login                     save an API token (Settings → Agents)
 *   ecoquery log --model gpt-5         log one use
 *   ecoquery footprint --days 7        what your logged use has cost
 *   ecoquery install claude-code       log every Claude Code reply by itself
 *   ecoquery mcp                       MCP over stdio, for clients without HTTP
 *
 * Run `ecoquery help` for everything.
 */
import {
	chmodSync,
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	readSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";

const VERSION = "1.0.0";
const DEFAULT_URL = "https://ecoquery.eu";
const CONFIG_DIR = join(
	process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
	"ecoquery"
);
const CONFIG_FILE = join(CONFIG_DIR, "config.json");
const CLAUDE_SETTINGS = join(
	process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"),
	"settings.json"
);
/** Hooks must never hold up the agent for long. */
const HOOK_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 15_000;
/** How much of a transcript's end to read when looking for the model */
const TRANSCRIPT_TAIL_BYTES = 256 * 1024;
/** Model ids often end in a release date: claude-sonnet-4-5-20250929 */
const DATE_SUFFIX = /-\d{8}$/u;
const HOOK_MARKER = "hook claude-code";
const TRAILING_SLASHES = /\/+$/u;

const HELP = `ecoquery ${VERSION}: log AI usage to EcoQuery

Usage:
  ecoquery login [--url URL]       Save an API token. Make one under Settings → Agents.
                                   Reads the token from stdin when it isn't a terminal.
  ecoquery logout                  Forget the saved token.
  ecoquery whoami                  Show which site and token are in use.

  ecoquery log [options]           Log usage. Every option is optional.
      --count N                    How many prompts, images or videos (default 1)
      --model ID                   The model, e.g. claude-opus-4-5 or gpt-5
      --kind KIND                  See \`ecoquery kinds\`. Chosen from the model if left out.
      --tool NAME                  The app or agent (default "AI agent")
      --note TEXT                  A short note. Never put private content here.
      --date YYYY-MM-DD            Defaults to today (UTC)
  ecoquery footprint [--days N]    Totals for the last N days (default 30).
  ecoquery kinds                   The kinds of usage and their energy per use.

  ecoquery install claude-code     Add hooks so Claude Code logs every reply.
  ecoquery uninstall claude-code   Remove them again.
  ecoquery hook claude-code        What those hooks run. Reads hook input on stdin.

  ecoquery mcp                     Run the EcoQuery MCP server over stdio.

  Add --json to log, footprint or kinds for machine-readable output.

Environment:
  ECOQUERY_TOKEN, ECOQUERY_URL     Override the saved token and site.`;

class CliError extends Error {}

const readConfig = () => {
	try {
		return JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
	} catch {
		return {};
	}
};

const writeConfig = (config) => {
	mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
	writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`, {
		mode: 0o600,
	});
	chmodSync(CONFIG_FILE, 0o600);
};

const settings = () => {
	const config = readConfig();
	return {
		url: (process.env.ECOQUERY_URL || config.url || DEFAULT_URL).replace(
			TRAILING_SLASHES,
			""
		),
		token: process.env.ECOQUERY_TOKEN || config.token || null,
	};
};

const requireToken = () => {
	const s = settings();
	if (!s.token) {
		throw new CliError(
			"No API token. Run `ecoquery login`, or set ECOQUERY_TOKEN."
		);
	}
	return s;
};

/** Calls the EcoQuery API and returns the parsed JSON, or throws a CliError. */
const api = async (path, { method = "GET", body, timeout } = {}) => {
	const { url, token } = requireToken();
	let response;
	try {
		response = await fetch(`${url}${path}`, {
			method,
			headers: {
				authorization: `Bearer ${token}`,
				"content-type": "application/json",
				"user-agent": `ecoquery-cli/${VERSION}`,
			},
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(timeout ?? REQUEST_TIMEOUT_MS),
		});
	} catch (error) {
		throw new CliError(`Could not reach ${url}: ${error.message}`, {
			cause: error,
		});
	}
	const data = await response.json().catch(() => ({}));
	if (!response.ok) {
		const issues = data.issues
			?.map((i) => `${i.path.join(".")}: ${i.message}`)
			.join("; ");
		throw new CliError(
			[data.error || `HTTP ${response.status}`, issues]
				.filter(Boolean)
				.join(" ")
		);
	}
	return data;
};

const readStdin = async () => {
	const chunks = [];
	for await (const chunk of process.stdin) {
		chunks.push(chunk);
	}
	return Buffer.concat(chunks).toString("utf8");
};

/** Asks for the token without echoing it, so it stays out of shell history. */
const promptHidden = (question) =>
	new Promise((resolve) => {
		const rl = createInterface({
			input: process.stdin,
			output: process.stdout,
			terminal: true,
		});
		rl._writeToOutput = (s) => {
			if (s.startsWith(question)) {
				process.stdout.write(s);
			}
		};
		rl.question(question, (answer) => {
			rl.close();
			process.stdout.write("\n");
			resolve(answer);
		});
	});

const login = async (args) => {
	const { values, positionals } = parseArgs({
		args,
		options: { url: { type: "string" } },
		allowPositionals: true,
	});
	let [token] = positionals;
	if (!token) {
		token = process.stdin.isTTY
			? await promptHidden("API token (from Settings → Agents): ")
			: await readStdin();
	}
	token = token.trim();
	if (!token.startsWith("eq_")) {
		throw new CliError("That doesn't look like an EcoQuery token (eq_…).");
	}
	const config = readConfig();
	const url = (values.url || config.url || DEFAULT_URL).replace(
		TRAILING_SLASHES,
		""
	);
	process.env.ECOQUERY_TOKEN = token;
	process.env.ECOQUERY_URL = url;
	await api("/api/v1/footprint?days=1");
	writeConfig({ ...config, url, token });
	console.log(`Signed in to ${url}. Token saved in ${CONFIG_FILE}.`);
};

const logout = () => {
	const { token: _removed, ...rest } = readConfig();
	if (Object.keys(rest).length > 0) {
		writeConfig(rest);
	} else {
		rmSync(CONFIG_FILE, { force: true });
	}
	console.log("Token removed.");
};

const whoami = () => {
	const { url, token } = settings();
	console.log(
		token ? `${url} with token ${token.slice(0, 10)}…` : `${url}, not signed in`
	);
};

const log = async (args) => {
	const { values } = parseArgs({
		args,
		options: {
			count: { type: "string" },
			model: { type: "string" },
			kind: { type: "string" },
			tool: { type: "string" },
			note: { type: "string" },
			date: { type: "string" },
			json: { type: "boolean" },
		},
	});
	const { json, count, ...rest } = values;
	const body = { ...rest };
	if (count !== undefined) {
		body.count = Number(count);
	}
	const data = await api("/api/v1/usage", { method: "POST", body });
	console.log(json ? JSON.stringify(data.entry, null, 2) : data.message);
};

const footprint = async (args) => {
	const { values } = parseArgs({
		args,
		options: { days: { type: "string" }, json: { type: "boolean" } },
	});
	const days = values.days ? `?days=${encodeURIComponent(values.days)}` : "";
	const data = await api(`/api/v1/footprint${days}`);
	console.log(
		values.json ? JSON.stringify(data.footprint, null, 2) : data.message
	);
};

const kinds = async (args) => {
	const { values } = parseArgs({
		args,
		options: { json: { type: "boolean" } },
	});
	const { url } = settings();
	const response = await fetch(`${url}/api/v1/kinds`);
	const data = await response.json();
	if (values.json) {
		console.log(JSON.stringify(data.kinds, null, 2));
		return;
	}
	for (const k of data.kinds) {
		console.log(
			`${k.key.padEnd(16)} ${k.label}: about ${k.energyWh.toPrecision(3)} Wh per ${k.unit} (${k.lowWh.toPrecision(2)}–${k.highWh.toPrecision(3)})`
		);
	}
};

// ---------------------------------------------------------------------------
// Claude Code
// ---------------------------------------------------------------------------

/** The last end of a file, without reading all of a long transcript. */
const readTail = (path, bytes) => {
	const fd = openSync(path, "r");
	try {
		const { size } = fstatSync(fd);
		const length = Math.min(size, bytes);
		const buffer = Buffer.alloc(length);
		readSync(fd, buffer, 0, length, size - length);
		return buffer.toString("utf8");
	} finally {
		closeSync(fd);
	}
};

/** The model of the last assistant message in a Claude Code transcript. */
export const modelFromTranscript = (text) => {
	const lines = text.split("\n");
	for (let i = lines.length - 1; i >= 0; i -= 1) {
		const line = lines[i];
		if (!line.includes('"assistant"')) {
			continue;
		}
		try {
			const model = JSON.parse(line)?.message?.model;
			if (typeof model === "string" && !model.startsWith("<")) {
				return model.replace(DATE_SUFFIX, "");
			}
		} catch {
			// A line cut in half at the start of the tail, or not JSON.
		}
	}
	return null;
};

/**
 * Run by Claude Code's Stop and SubagentStop hooks: logs one reply. It never
 * fails the hook or prints anything, so it can't disturb the session.
 */
const hookClaudeCode = async () => {
	try {
		const input = JSON.parse((await readStdin()) || "{}");
		let model = null;
		const transcript = input.agent_transcript_path || input.transcript_path;
		if (transcript && existsSync(transcript)) {
			model = modelFromTranscript(readTail(transcript, TRANSCRIPT_TAIL_BYTES));
		}
		const body = { tool: "Claude Code", count: 1 };
		if (model) {
			body.model = model;
		}
		await api("/api/v1/usage", {
			method: "POST",
			body,
			timeout: HOOK_TIMEOUT_MS,
		});
	} catch (error) {
		if (process.env.ECOQUERY_DEBUG) {
			console.error(`ecoquery: ${error.message}`);
		}
	}
};

/** The command Claude Code should run: this file, wherever it lives. */
const hookCommand = () => {
	const script = realpathSync(process.argv[1]);
	if (script.includes(`${join("_npx", "")}`)) {
		return `npx -y @rivi-software/ecoquery ${HOOK_MARKER}`;
	}
	return `"${process.execPath}" "${script}" ${HOOK_MARKER}`;
};

const HOOK_EVENTS = ["Stop", "SubagentStop"];

const isOurs = (group) =>
	group?.hooks?.some((h) => h.command?.includes(HOOK_MARKER));

const readClaudeSettings = () => {
	if (!existsSync(CLAUDE_SETTINGS)) {
		return {};
	}
	try {
		return JSON.parse(readFileSync(CLAUDE_SETTINGS, "utf8"));
	} catch (error) {
		throw new CliError(
			`${CLAUDE_SETTINGS} isn't valid JSON, so it was left alone. Fix it and try again.`,
			{ cause: error }
		);
	}
};

const writeClaudeSettings = (config) => {
	mkdirSync(dirname(CLAUDE_SETTINGS), { recursive: true });
	writeFileSync(CLAUDE_SETTINGS, `${JSON.stringify(config, null, 2)}\n`);
};

const installClaudeCode = () => {
	requireToken();
	const config = readClaudeSettings();
	config.hooks ??= {};
	const command = hookCommand();
	for (const event of HOOK_EVENTS) {
		const groups = (config.hooks[event] ?? []).filter((g) => !isOurs(g));
		groups.push({
			hooks: [{ type: "command", command, timeout: HOOK_TIMEOUT_MS / 1000 }],
		});
		config.hooks[event] = groups;
	}
	writeClaudeSettings(config);
	console.log(
		`Added Stop and SubagentStop hooks to ${CLAUDE_SETTINGS}.\nClaude Code now logs one long or reasoning prompt per reply, with its model. New sessions pick this up.`
	);
};

const uninstallClaudeCode = () => {
	const { hooks = {}, ...config } = readClaudeSettings();
	const kept = Object.fromEntries(
		Object.entries(hooks)
			.map(([event, groups]) => [
				event,
				HOOK_EVENTS.includes(event) ? groups.filter((g) => !isOurs(g)) : groups,
			])
			.filter(([, groups]) => groups.length > 0)
	);
	if (Object.keys(kept).length > 0) {
		config.hooks = kept;
	}
	writeClaudeSettings(config);
	console.log(`Removed the EcoQuery hooks from ${CLAUDE_SETTINGS}.`);
};

// ---------------------------------------------------------------------------
// MCP over stdio
// ---------------------------------------------------------------------------

/**
 * Relays newline-delimited JSON-RPC from stdin to the remote MCP endpoint,
 * one message at a time and in order, and writes the replies to stdout.
 */
const mcp = async () => {
	const { url, token } = requireToken();
	const rl = createInterface({ input: process.stdin, terminal: false });
	for await (const line of rl) {
		if (!line.trim()) {
			continue;
		}
		let id = null;
		try {
			id = JSON.parse(line)?.id ?? null;
		} catch {
			// Sent on as is: the server answers with a parse error.
		}
		try {
			const response = await fetch(`${url}/mcp`, {
				method: "POST",
				headers: {
					authorization: `Bearer ${token}`,
					"content-type": "application/json",
					accept: "application/json, text/event-stream",
					"user-agent": `ecoquery-cli/${VERSION}`,
				},
				body: line,
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			});
			if (response.status === 202) {
				continue;
			}
			const reply = await response.text();
			const isJsonRpc = reply.includes('"jsonrpc"');
			if (isJsonRpc) {
				process.stdout.write(`${reply.trim()}\n`);
				continue;
			}
			const data = JSON.parse(reply || "{}");
			throw new Error(data.error || `HTTP ${response.status}`);
		} catch (error) {
			if (id !== null) {
				process.stdout.write(
					`${JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32_603, message: error.message } })}\n`
				);
			}
		}
	}
};

// ---------------------------------------------------------------------------

const COMMANDS = {
	login,
	logout,
	whoami,
	log,
	footprint,
	status: footprint,
	kinds,
	mcp,
	hook: (args) => {
		if (args[0] !== "claude-code") {
			throw new CliError("Only `ecoquery hook claude-code` exists so far.");
		}
		return hookClaudeCode();
	},
	install: (args) => {
		if (args[0] !== "claude-code") {
			throw new CliError(
				"Only Claude Code has hooks to install. Other agents can use `ecoquery mcp` or `ecoquery log`."
			);
		}
		return installClaudeCode();
	},
	uninstall: (args) => {
		if (args[0] !== "claude-code") {
			throw new CliError("Only `ecoquery uninstall claude-code` exists.");
		}
		return uninstallClaudeCode();
	},
	version: () => console.log(VERSION),
	help: () => console.log(HELP),
};

const main = async () => {
	const [name = "help", ...args] = process.argv.slice(2);
	const command =
		COMMANDS[name] ?? (["-h", "--help"].includes(name) ? COMMANDS.help : null);
	if (!command) {
		console.error(`Unknown command: ${name}\n\n${HELP}`);
		process.exitCode = 2;
		return;
	}
	try {
		await command(args);
	} catch (error) {
		if (
			!(error instanceof CliError || error?.code?.startsWith?.("ERR_PARSE"))
		) {
			throw error;
		}
		console.error(`ecoquery: ${error.message}`);
		process.exitCode = 1;
	}
};

const isMain =
	process.argv[1] &&
	realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url));
if (isMain) {
	await main();
}
