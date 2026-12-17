#!/usr/bin/env node
/**
 * ecoquery: log AI usage to EcoQuery from a terminal, a script or an agent,
 * import ChatGPT and Claude history, and export it all again.
 * One file, no dependencies, Node 18 or later.
 *
 *   ecoquery login                     save an API token (Settings → Agents)
 *   ecoquery log --model gpt-5         log one use
 *   ecoquery footprint --days 7        what your logged use has cost
 *   ecoquery import export.zip         count a chat export here, send the counts
 *   ecoquery export -o usage.csv       everything stored about your usage
 *   ecoquery install claude-code       log every Claude Code reply by itself
 *   ecoquery mcp                       MCP over stdio, for clients without HTTP
 *
 * Run `ecoquery help` for everything.
 */
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	readSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import nodePath from "node:path";
import { createInterface } from "node:readline";
import { parseArgs, promisify } from "node:util";
import { inflateRawSync } from "node:zlib";

const VERSION = "1.1.2";
const DEFAULT_URL = "https://ecoquery.eu";
const CONFIG_DIR = nodePath.join(
	process.env.XDG_CONFIG_HOME || nodePath.join(homedir(), ".config"),
	"ecoquery"
);
const CONFIG_FILE = nodePath.join(CONFIG_DIR, "config.json");
const CLAUDE_SETTINGS = nodePath.join(
	process.env.CLAUDE_CONFIG_DIR || nodePath.join(homedir(), ".claude"),
	"settings.json"
);
/** Hooks must never hold up the agent for long. */
const HOOK_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 15_000;
/** Saving years of chat history is one bigger database write */
const IMPORT_TIMEOUT_MS = 60_000;
/** How much of a transcript's end to read when looking for the model */
const TRANSCRIPT_TAIL_BYTES = 256 * 1024;
/** Model ids often end in a release date: claude-sonnet-4-5-20250929 */
const DATE_SUFFIX = /-\d{8}$/u;
/** Claude Code takes "opus[1m]" for the long context window of a model */
const CONTEXT_SUFFIX = /\[\w+\]$/u;
/** The model Claude Code was started with: --model opus, --model=claude-opus-4-5 */
const MODEL_FLAG = /(?:^|\s)--model(?:=|\s+)(?<model>\S+)/u;
/** Claude Code's model aliases. ANTHROPIC_DEFAULT_<ALIAS>_MODEL can repoint each. */
const MODEL_ALIASES = new Set(["fable", "haiku", "opus", "sonnet"]);
const PS_TIMEOUT_MS = 1000;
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

  ecoquery import FILE [--dry-run] Import a ChatGPT or Claude data export: the .zip, its
                                   conversations.json, or the folder it was unzipped into.
                                   Responses are counted on this computer and only counts
                                   per day and model are sent, never the messages. Replaces
                                   your earlier import from the same app. --dry-run counts
                                   without sending. ChatGPT: Settings → Data controls →
                                   Export data. Claude: Settings → Privacy → Export data.
  ecoquery imports                 List your imports.
  ecoquery imports remove APP      Delete your chatgpt or claude import.
  ecoquery export [options]        Everything stored about your usage.
      --format json|csv            json (default): entries, imports and settings.
                                   csv: one row per entry.
      --from, --to YYYY-MM-DD      Only entries in this range.
      --output FILE, -o FILE       Write to FILE, not the terminal. A .csv name means CSV.

  ecoquery install claude-code     Add hooks so Claude Code logs every reply.
  ecoquery uninstall claude-code   Remove them again.
  ecoquery hook claude-code        What those hooks run. Reads hook input on stdin.

  ecoquery mcp                     Run the EcoQuery MCP server over stdio. It adds an
                                   import_chat_export tool that reads exports here.

  Add --json to log, footprint, kinds, import or imports for machine-readable output.

Environment:
  ECOQUERY_TOKEN, ECOQUERY_URL     Override the saved token and site.

EcoQuery is created and operated by RIVI Software: https://rivi.software`;

class CliError extends Error {
	name = "CliError";
}

const readConfig = () => {
	try {
		return JSON.parse(readFileSync(CONFIG_FILE, "utf-8"));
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

/** Validation issues worth showing; a bad import could otherwise list thousands */
const MAX_ISSUES_SHOWN = 5;

/** Calls the EcoQuery API and returns the response, or throws a CliError if it failed. */
const request = async (path, { method = "GET", body, timeout } = {}) => {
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
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		const issues = data.issues
			?.slice(0, MAX_ISSUES_SHOWN)
			.map((i) => `${i.path.join(".")}: ${i.message}`)
			.join("; ");
		throw new CliError(
			[data.error || `HTTP ${response.status}`, issues]
				.filter(Boolean)
				.join(" ")
		);
	}
	return response;
};

/** Calls the EcoQuery API and returns the parsed JSON, or throws a CliError. */
const api = async (path, options) => {
	const response = await request(path, options);
	return response.json().catch(() => ({}));
};

const readStdin = async () => {
	const chunks = [];
	for await (const chunk of process.stdin) {
		chunks.push(chunk);
	}
	return Buffer.concat(chunks).toString("utf-8");
};

/** Asks for the token without echoing it, so it stays out of shell history. */
const promptHidden = async (question) => {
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
	// rl.question takes a callback; Node documents promisify for it.
	const ask = promisify(rl.question).bind(rl);
	const answer = await ask(question);
	rl.close();
	process.stdout.write("\n");
	return answer;
};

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
// Chat exports
// ---------------------------------------------------------------------------

/** conversations.json, or conversations-1.json and so on when one is split */
const CONVERSATIONS_FILE = /(?:^|\/)conversations(?:-\d+)?\.json$/u;
const BYTE_ORDER_MARK = /^﻿/u;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;
const CSV_FILE = /\.csv$/iu;
/** Timestamps below this are in seconds, the rest in milliseconds */
const MILLISECOND_TIMESTAMPS_FROM = 1e12;
const MS_PER_SECOND = 1000;
/** What the server keeps of a model name or a file name */
const MAX_MODEL_LENGTH = 100;
const MAX_FILE_NAME_LENGTH = 200;
const PROVIDER_NAMES = { chatgpt: "ChatGPT", claude: "Claude" };
const EXPORT_FORMATS = new Set(["json", "csv"]);

const NOT_AN_EXPORT =
	"Use the .zip from a ChatGPT or Claude data export, its conversations.json, or the folder it was unzipped into.";
const DAMAGED_ZIP =
	"This zip is damaged or incomplete. Download the export again, or unzip it and import the folder.";

// A zip ends with a table of its files, which says where each one starts.
// Exports over 4 GB or 65,535 files use the ZIP64 versions of these records.
const ZIP_END = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ZIP64_END = 0x06_06_4b_50;
const ZIP64_LOCATOR = 0x07_06_4b_50;
const ZIP_CENTRAL_FILE = 0x02_01_4b_50;
const ZIP_LOCAL_FILE = 0x04_03_4b_50;
const ZIP64_EXTRA_FIELD = 1;
const ZIP_END_SIZE = 22;
const ZIP64_END_SIZE = 56;
const ZIP64_LOCATOR_SIZE = 20;
const ZIP_CENTRAL_FILE_SIZE = 46;
const ZIP_LOCAL_FILE_SIZE = 30;
const ZIP_MAX_COMMENT = 0xff_ff;
/** A 4-byte size or offset with this value is in the ZIP64 extra field */
const ZIP_IN_ZIP64 = 0xff_ff_ff_ff;
const ZIP_STORED = 0;
const ZIP_DEFLATED = 8;

/** Reads exactly `length` bytes from `position` on. */
const readAt = (fd, position, length) => {
	const buffer = Buffer.alloc(length);
	let done = 0;
	while (done < length) {
		const bytes = readSync(fd, buffer, done, length - done, position + done);
		if (bytes === 0) {
			throw new CliError(DAMAGED_ZIP);
		}
		done += bytes;
	}
	return buffer;
};

/** Where a zip's table of files starts, how long it is and how many it lists. */
const zipDirectory = (fd, fileSize) => {
	const tailLength = Math.min(fileSize, ZIP_END_SIZE + ZIP_MAX_COMMENT);
	const tailStart = fileSize - tailLength;
	const tail = readAt(fd, tailStart, tailLength);
	const end = tail.lastIndexOf(ZIP_END, tailLength - ZIP_END_SIZE);
	if (end === -1) {
		throw new CliError(DAMAGED_ZIP);
	}
	const endAt = tailStart + end;
	if (endAt >= ZIP64_LOCATOR_SIZE) {
		const locator = readAt(fd, endAt - ZIP64_LOCATOR_SIZE, ZIP64_LOCATOR_SIZE);
		if (locator.readUInt32LE(0) === ZIP64_LOCATOR) {
			const end64 = readAt(
				fd,
				Number(locator.readBigUInt64LE(8)),
				ZIP64_END_SIZE
			);
			if (end64.readUInt32LE(0) !== ZIP64_END) {
				throw new CliError(DAMAGED_ZIP);
			}
			return {
				files: Number(end64.readBigUInt64LE(32)),
				length: Number(end64.readBigUInt64LE(40)),
				offset: Number(end64.readBigUInt64LE(48)),
			};
		}
	}
	return {
		files: tail.readUInt16LE(end + 10),
		length: tail.readUInt32LE(end + 12),
		offset: tail.readUInt32LE(end + 16),
	};
};

/**
 * A file's real sizes and offset, from the ZIP64 extra field when the table
 * holds 0xFFFFFFFF instead. The field lists only those, in this order.
 */
const withZip64Values = (table, extraStart, extraEnd, file) => {
	let at = extraStart;
	while (at + 4 <= extraEnd) {
		const id = table.readUInt16LE(at);
		const size = table.readUInt16LE(at + 2);
		if (id === ZIP64_EXTRA_FIELD) {
			let field = at + 4;
			const real = (value) => {
				if (value !== ZIP_IN_ZIP64) {
					return value;
				}
				const big = Number(table.readBigUInt64LE(field));
				field += 8;
				return big;
			};
			const size64 = real(file.size);
			const compressedSize = real(file.compressedSize);
			const offset = real(file.offset);
			return { ...file, size: size64, compressedSize, offset };
		}
		at += 4 + size;
	}
	return file;
};

/** The files a zip holds, with where each one's data starts. */
const zipFiles = (fd, fileSize) => {
	const directory = zipDirectory(fd, fileSize);
	if (directory.offset + directory.length > fileSize) {
		throw new CliError(DAMAGED_ZIP);
	}
	const table = readAt(fd, directory.offset, directory.length);
	const files = [];
	let at = 0;
	for (let n = 0; n < directory.files; n += 1) {
		const fits = at + ZIP_CENTRAL_FILE_SIZE <= table.length;
		if (!fits || table.readUInt32LE(at) !== ZIP_CENTRAL_FILE) {
			throw new CliError(DAMAGED_ZIP);
		}
		const nameEnd = at + ZIP_CENTRAL_FILE_SIZE + table.readUInt16LE(at + 28);
		const extraEnd = nameEnd + table.readUInt16LE(at + 30);
		files.push(
			withZip64Values(table, nameEnd, extraEnd, {
				name: table.toString("utf-8", at + ZIP_CENTRAL_FILE_SIZE, nameEnd),
				encrypted: table.readUInt16LE(at + 8) % 2 === 1,
				method: table.readUInt16LE(at + 10),
				compressedSize: table.readUInt32LE(at + 20),
				size: table.readUInt32LE(at + 24),
				offset: table.readUInt32LE(at + 42),
			})
		);
		at = extraEnd + table.readUInt16LE(at + 32);
	}
	return files;
};

/** One file from a zip, uncompressed. */
const unzipFile = (fd, file) => {
	if (file.encrypted) {
		throw new CliError(
			"This zip is password-protected. Unzip it and import the folder instead."
		);
	}
	const header = readAt(fd, file.offset, ZIP_LOCAL_FILE_SIZE);
	if (header.readUInt32LE(0) !== ZIP_LOCAL_FILE) {
		throw new CliError(DAMAGED_ZIP);
	}
	const dataStart =
		file.offset +
		ZIP_LOCAL_FILE_SIZE +
		header.readUInt16LE(26) +
		header.readUInt16LE(28);
	const data = readAt(fd, dataStart, file.compressedSize);
	if (file.method === ZIP_STORED) {
		return data;
	}
	if (file.method !== ZIP_DEFLATED) {
		throw new CliError(
			"This zip is compressed in a way ecoquery can't read. Unzip it and import the folder instead."
		);
	}
	try {
		return inflateRawSync(data);
	} catch (error) {
		throw new CliError(DAMAGED_ZIP, { cause: error });
	}
};

const startsLikeZip = (path, size) => {
	if (size < 2) {
		return false;
	}
	const fd = openSync(path, "r");
	try {
		return readAt(fd, 0, 2).toString("latin1") === "PK";
	} finally {
		closeSync(fd);
	}
};

/** The conversations files of an export, from its zip, its folder or itself. */
const conversationFiles = (path) => {
	let stats;
	try {
		stats = statSync(path);
	} catch (error) {
		throw new CliError(`Nothing found at ${path}.`, { cause: error });
	}
	if (stats.isDirectory()) {
		const names = readdirSync(path).filter((name) =>
			CONVERSATIONS_FILE.test(name)
		);
		// Sorted in place: toSorted needs Node 20 and the CLI supports Node 18.
		names.sort();
		if (names.length === 0) {
			throw new CliError(`No conversations.json in ${path}. ${NOT_AN_EXPORT}`);
		}
		return names.map((name) => readFileSync(nodePath.join(path, name)));
	}
	if (!startsLikeZip(path, stats.size)) {
		return [readFileSync(path)];
	}
	const fd = openSync(path, "r");
	try {
		const files = zipFiles(fd, stats.size).filter((file) =>
			CONVERSATIONS_FILE.test(file.name)
		);
		if (files.length === 0) {
			throw new CliError(`No conversations.json in this zip. ${NOT_AN_EXPORT}`);
		}
		return files.map((file) => unzipFile(fd, file));
	} finally {
		closeSync(fd);
	}
};

/** A conversations file, parsed. Errors never quote it: it holds the user's chats. */
const parseConversations = (bytes) => {
	let text;
	try {
		text = bytes.toString("utf-8").replace(BYTE_ORDER_MARK, "");
	} catch (error) {
		throw new CliError(
			"This export's conversations are too big to read (over about 500 MB).",
			{ cause: error }
		);
	}
	let conversations;
	try {
		conversations = JSON.parse(text);
	} catch (error) {
		throw new CliError(`This isn't valid JSON. ${NOT_AN_EXPORT}`, {
			cause: error,
		});
	}
	if (!Array.isArray(conversations)) {
		throw new CliError(`Expected a list of conversations. ${NOT_AN_EXPORT}`);
	}
	return conversations;
};

/** "2024-10-27" from a timestamp in seconds, milliseconds or ISO form. */
const isoDate = (value) => {
	let date = null;
	if (typeof value === "number" && Number.isFinite(value)) {
		date = new Date(
			value < MILLISECOND_TIMESTAMPS_FROM ? value * MS_PER_SECOND : value
		);
	} else if (typeof value === "string") {
		date = new Date(value);
	}
	if (!date || Number.isNaN(date.getTime())) {
		return null;
	}
	const day = date.toISOString().slice(0, 10);
	return ISO_DAY.test(day) ? day : null;
};

/** The model a reply names, as written, or null. The server tidies it up. */
const modelName = (value) =>
	typeof value === "string" && value.trim() !== ""
		? value.trim().slice(0, MAX_MODEL_LENGTH)
		: null;

/** Counts per day, model and kind; text responses leave the kind to the server. */
const dayCounter = () => {
	const days = new Map();
	const add = (date, count, { model = null, kind = null } = {}) => {
		const key = `${date}|${kind ?? ""}|${model ?? ""}`;
		const day = days.get(key) ?? { date, count: 0 };
		if (model) {
			day.model = model;
		}
		if (kind) {
			day.kind = kind;
		}
		day.count += count;
		days.set(key, day);
	};
	return { add, days: () => [...days.values()] };
};

const isImagePart = (part) =>
	typeof part === "object" &&
	part !== null &&
	part.content_type === "image_asset_pointer";

const hasText = (parts) =>
	parts.some((p) => typeof p === "string" && p.trim().length > 0);

/** Counts one ChatGPT message: a generated image or a text reply. */
const countChatGptMessage = (counter, message, date) => {
	const role = message.author?.role;
	const parts = Array.isArray(message.content?.parts)
		? message.content.parts
		: [];
	const images = parts.filter(isImagePart).length;
	if (role === "tool" && images > 0) {
		counter.add(date, images, { kind: "image" });
		return;
	}
	const isTextReply =
		role === "assistant" && message.content?.content_type === "text";
	if (isTextReply && hasText(parts)) {
		const model = modelName(
			message.metadata?.model_slug ?? message.metadata?.default_model_slug
		);
		counter.add(date, 1, { model });
	}
};

const countChatGpt = (conversations) => {
	const counter = dayCounter();
	for (const conversation of conversations) {
		const fallback = isoDate(conversation?.create_time);
		for (const node of Object.values(conversation?.mapping ?? {})) {
			const message = node?.message;
			const date = message ? (isoDate(message.create_time) ?? fallback) : null;
			if (message && date) {
				countChatGptMessage(counter, message, date);
			}
		}
	}
	return counter.days();
};

const countClaude = (conversations) => {
	const counter = dayCounter();
	for (const conversation of conversations) {
		const fallback = isoDate(conversation?.created_at);
		const messages = Array.isArray(conversation?.chat_messages)
			? conversation.chat_messages
			: [];
		for (const message of messages) {
			const date =
				message?.sender === "assistant"
					? (isoDate(message.created_at) ?? fallback)
					: null;
			if (date) {
				// Claude exports rarely name the model; use it when they do
				const model = modelName(message.model ?? conversation.model);
				counter.add(date, 1, { model });
			}
		}
	}
	return counter.days();
};

/**
 * Counts the AI responses in an export's conversations, per day and model.
 * This is the only code that reads the messages, and none of their text
 * leaves it: the result holds dates, model names and counts.
 */
export const countConversations = (conversations) => {
	const first = conversations.find((c) => c && typeof c === "object");
	if (!first) {
		throw new CliError("This export has no conversations.");
	}
	if ("mapping" in first) {
		return {
			provider: "chatgpt",
			conversations: conversations.length,
			days: countChatGpt(conversations),
		};
	}
	if ("chat_messages" in first) {
		return {
			provider: "claude",
			conversations: conversations.length,
			days: countClaude(conversations),
		};
	}
	throw new CliError(`Unrecognised format. ${NOT_AN_EXPORT}`);
};

const expandHome = (path) =>
	path === "~" || path.startsWith("~/")
		? nodePath.join(homedir(), path.slice(1))
		: path;

/**
 * Reads a ChatGPT or Claude export and returns exactly what an import sends:
 * the app, how many conversations, counts per day and model, and the name
 * of the file.
 */
export const readChatExport = (path) => {
	const fullPath = expandHome(path);
	const conversations = conversationFiles(fullPath).flatMap((bytes) =>
		parseConversations(bytes)
	);
	const counted = countConversations(conversations);
	if (counted.days.length === 0) {
		throw new CliError("No AI responses found in this export.");
	}
	return {
		...counted,
		fileName: nodePath.basename(fullPath).slice(0, MAX_FILE_NAME_LENGTH),
	};
};

const plural = (n, singular, pluralForm = `${singular}s`) =>
	`${n.toLocaleString("en")} ${n === 1 ? singular : pluralForm}`;

/** One line on what an export holds, before anything is sent. */
const describeCounts = ({ provider, conversations, days }) => {
	const total = days.reduce((n, d) => n + d.count, 0);
	const images = days
		.filter((d) => d.kind === "image")
		.reduce((n, d) => n + d.count, 0);
	const responses = plural(total - images, "response");
	const what =
		images > 0 ? `${responses} and ${plural(images, "image")}` : responses;
	const dates = days.map((d) => d.date);
	dates.sort();
	return `Your ${PROVIDER_NAMES[provider]} export has ${what} in ${plural(conversations, "conversation")}, ${dates[0]} to ${dates.at(-1)}.`;
};

const importChats = async (args) => {
	const { values, positionals } = parseArgs({
		args,
		options: { "dry-run": { type: "boolean" }, json: { type: "boolean" } },
		allowPositionals: true,
	});
	if (positionals.length !== 1) {
		throw new CliError(
			`Name the export to import: \`ecoquery import <file>\`. ${NOT_AN_EXPORT}`
		);
	}
	const dryRun = values["dry-run"];
	if (!dryRun) {
		// Before reading what can be a big file
		requireToken();
	}
	const upload = readChatExport(positionals[0]);
	if (dryRun) {
		console.log(
			values.json
				? JSON.stringify(upload, null, 2)
				: `${describeCounts(upload)}\nNothing was sent. Run it again without --dry-run to import these counts.`
		);
		return;
	}
	const data = await api("/api/v1/imports", {
		method: "POST",
		body: upload,
		timeout: IMPORT_TIMEOUT_MS,
	});
	console.log(
		values.json ? JSON.stringify(data.import, null, 2) : data.message
	);
};

const imports = async (args) => {
	const { values, positionals } = parseArgs({
		args,
		options: { json: { type: "boolean" } },
		allowPositionals: true,
	});
	const [action, provider, ...rest] = positionals;
	if (action === undefined) {
		const data = await api("/api/v1/imports");
		console.log(
			values.json ? JSON.stringify(data.imports, null, 2) : data.message
		);
		return;
	}
	const isRemove =
		action === "remove" &&
		Object.hasOwn(PROVIDER_NAMES, provider ?? "") &&
		rest.length === 0;
	if (!isRemove) {
		throw new CliError(
			"`ecoquery imports` lists your imports, and `ecoquery imports remove chatgpt` (or claude) deletes one."
		);
	}
	const data = await api(`/api/v1/imports?provider=${provider}`, {
		method: "DELETE",
	});
	console.log(
		values.json ? JSON.stringify(data.removed, null, 2) : data.message
	);
};

/** Rows in a CSV export: line breaks outside quotes, less the header's. */
export const csvRows = (csv) => {
	let lines = 0;
	let quoted = false;
	for (const char of csv) {
		if (char === '"') {
			quoted = !quoted;
		} else if (char === "\n" && !quoted) {
			lines += 1;
		}
	}
	return Math.max(0, lines - 1);
};

/** The export as text to save, and how many entries it holds. */
const exportBody = async (response, format) => {
	if (format === "csv") {
		const csv = await response.text();
		return { body: csv, entries: csvRows(csv) };
	}
	const data = await response.json();
	return {
		body: `${JSON.stringify(data, null, 2)}\n`,
		entries: data.entries.length,
	};
};

const exportUsage = async (args) => {
	const { values } = parseArgs({
		args,
		options: {
			format: { type: "string" },
			from: { type: "string" },
			to: { type: "string" },
			output: { type: "string", short: "o" },
		},
	});
	const format =
		values.format ?? (CSV_FILE.test(values.output ?? "") ? "csv" : "json");
	if (!EXPORT_FORMATS.has(format)) {
		throw new CliError("--format is json or csv.");
	}
	const query = new URLSearchParams({ format });
	for (const key of ["from", "to"]) {
		if (values[key]) {
			query.set(key, values[key]);
		}
	}
	const { body, entries } = await exportBody(
		await request(`/api/v1/export?${query}`),
		format
	);
	if (!values.output) {
		process.stdout.write(body);
		return;
	}
	writeFileSync(values.output, body);
	console.log(
		`Saved ${plural(entries, "entry", "entries")} to ${values.output}.`
	);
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
		return buffer.toString("utf-8");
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

const tidyModel = (model) =>
	model.replace(CONTEXT_SUFFIX, "").replace(DATE_SUFFIX, "");

/**
 * The model a Claude Code command line names with --model, else the one
 * ANTHROPIC_MODEL names, which is the order Claude Code itself goes by.
 * An alias becomes the model it stands for. Other words, like "default",
 * don't say which model, so they give null, as does naming none.
 */
export const modelFromCommandLine = (commandLine, env) => {
	const named =
		commandLine.match(MODEL_FLAG)?.groups?.model ?? env.ANTHROPIC_MODEL;
	if (!named) {
		return null;
	}
	const model = tidyModel(named);
	if (MODEL_ALIASES.has(model)) {
		const target = env[`ANTHROPIC_DEFAULT_${model.toUpperCase()}_MODEL`];
		return target ? tidyModel(target) : `claude-${model}`;
	}
	return model.includes("-") ? model : null;
};

/**
 * The command line of the Claude Code process running this hook, which
 * CLAUDE_PID names, or "" where ps can't tell (Windows).
 */
const claudeCommandLine = () => {
	try {
		return execFileSync(
			"ps",
			["-o", "args=", "-p", process.env.CLAUDE_PID || String(process.ppid)],
			{
				encoding: "utf-8",
				stdio: ["ignore", "pipe", "ignore"],
				timeout: PS_TIMEOUT_MS,
			}
		);
	} catch {
		return "";
	}
};

/**
 * The model that wrote the reply a hook reports: the last one in the
 * transcript. Sessions that keep no transcript, such as `claude -p
 * --no-session-persistence` and the SDK apps that run it, get a path to a
 * file that never appears, so for those it is the model Claude Code was
 * started with. Not for a subagent, which may run a different model.
 */
const hookModel = (input) => {
	const transcript = input.agent_transcript_path || input.transcript_path;
	if (transcript && existsSync(transcript)) {
		const model = modelFromTranscript(
			readTail(transcript, TRANSCRIPT_TAIL_BYTES)
		);
		if (model) {
			return model;
		}
	}
	if (input.hook_event_name === "SubagentStop") {
		return null;
	}
	return modelFromCommandLine(claudeCommandLine(), process.env);
};

/**
 * Run by Claude Code's Stop and SubagentStop hooks: logs one reply. It never
 * fails the hook or prints anything, so it can't disturb the session.
 */
const hookClaudeCode = async () => {
	try {
		const input = JSON.parse((await readStdin()) || "{}");
		const model = hookModel(input);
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
	if (script.includes(`${nodePath.join("_npx", "")}`)) {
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
		return JSON.parse(readFileSync(CLAUDE_SETTINGS, "utf-8"));
	} catch (error) {
		throw new CliError(
			`${CLAUDE_SETTINGS} isn't valid JSON, so it was left alone. Fix it and try again.`,
			{ cause: error }
		);
	}
};

const writeClaudeSettings = (config) => {
	mkdirSync(nodePath.dirname(CLAUDE_SETTINGS), { recursive: true });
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
 * A tool the stdio server adds to the remote server's, because it reads a
 * file on this computer, which the remote server can't. Only counts leave,
 * as with `ecoquery import`.
 */
const IMPORT_TOOL = {
	name: "import_chat_export",
	title: "Import a chat export",
	description:
		"Count the AI responses in a ChatGPT or Claude data export on this computer and save only the counts, per day and model, to the user's EcoQuery log. Replaces their earlier import from the same app. Give the path; never open the export yourself, since it holds the user's conversations.",
	inputSchema: {
		type: "object",
		properties: {
			path: {
				type: "string",
				description:
					"The export: the .zip from ChatGPT or Claude, its conversations.json, or the folder it was unzipped into. ~ is the home folder.",
			},
			dry_run: {
				type: "boolean",
				description: "Count and report without saving anything.",
			},
		},
		required: ["path"],
		additionalProperties: false,
	},
	annotations: {
		readOnlyHint: false,
		destructiveHint: true,
		idempotentHint: true,
	},
};

const toolResult = (text, isError = false) => ({
	content: [{ type: "text", text }],
	isError,
});

/** Runs import_chat_export. Failures go back as results, for the agent to read. */
const callImportTool = async (args) => {
	try {
		const path = typeof args?.path === "string" ? args.path.trim() : "";
		if (!path) {
			throw new CliError("Give the path of the export as path.");
		}
		const upload = readChatExport(path);
		if (args.dry_run === true) {
			return toolResult(`${describeCounts(upload)} Nothing was saved.`);
		}
		const data = await api("/api/v1/imports", {
			method: "POST",
			body: upload,
			timeout: IMPORT_TIMEOUT_MS,
		});
		return toolResult(data.message);
	} catch (error) {
		return toolResult(
			error instanceof Error ? error.message : String(error),
			true
		);
	}
};

/** The remote server's tools/list reply with the local tool added. */
export const withLocalTools = (replyText) => {
	let reply;
	try {
		reply = JSON.parse(replyText);
	} catch {
		return replyText;
	}
	const tools = reply?.result?.tools;
	if (
		!Array.isArray(tools) ||
		tools.some((t) => t?.name === IMPORT_TOOL.name)
	) {
		return replyText;
	}
	tools.push(IMPORT_TOOL);
	return JSON.stringify(reply);
};

/**
 * The Mcp-Session-Id the remote server gave at initialize, sent back with each
 * later message as the MCP spec asks. The server only uses it for analytics.
 */
let mcpSessionId = null;

/** Sends one message on to the remote MCP endpoint and returns its reply, if any. */
const relay = async (line, message, { url, token }) => {
	const response = await fetch(`${url}/mcp`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${token}`,
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
			"user-agent": `ecoquery-cli/${VERSION}`,
			...(mcpSessionId ? { "mcp-session-id": mcpSessionId } : {}),
		},
		body: line,
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (message?.method === "initialize") {
		mcpSessionId = response.headers.get("mcp-session-id");
	}
	if (response.status === 202) {
		return null;
	}
	const text = await response.text();
	const reply = text.trim();
	if (reply.includes('"jsonrpc"')) {
		return message?.method === "tools/list" ? withLocalTools(reply) : reply;
	}
	const data = JSON.parse(reply || "{}");
	throw new Error(data.error || `HTTP ${response.status}`);
};

/** The reply to one line of JSON-RPC, or null when none is due. */
const replyTo = async (line, server) => {
	let message = null;
	try {
		message = JSON.parse(line);
	} catch {
		// Sent on as is: the server answers with a parse error.
	}
	const id = message?.id ?? null;
	try {
		const isImport =
			message?.method === "tools/call" &&
			message.params?.name === IMPORT_TOOL.name;
		if (!isImport) {
			return await relay(line, message, server);
		}
		const result = await callImportTool(message.params.arguments);
		return id === null ? null : JSON.stringify({ jsonrpc: "2.0", id, result });
	} catch (error) {
		return id === null
			? null
			: JSON.stringify({
					jsonrpc: "2.0",
					id,
					error: { code: -32_603, message: error.message },
				});
	}
};

/**
 * Relays newline-delimited JSON-RPC from stdin to the remote MCP endpoint,
 * one message at a time and in order, and writes the replies to stdout.
 * import_chat_export is answered here instead (see IMPORT_TOOL).
 */
const mcp = async () => {
	const server = requireToken();
	const rl = createInterface({ input: process.stdin, terminal: false });
	for await (const line of rl) {
		if (line.trim()) {
			const reply = await replyTo(line, server);
			if (reply !== null) {
				process.stdout.write(`${reply}\n`);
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
	import: importChats,
	imports,
	export: exportUsage,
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
