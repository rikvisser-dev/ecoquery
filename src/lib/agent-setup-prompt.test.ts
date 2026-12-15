import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import { agentSetupPrompt } from "./agent-setup-prompt";
import type { McpTools } from "./mcp";
import { handleMcpMessage } from "./mcp";
import { CLI_PACKAGE, SITE_URL } from "./site";

const TOKEN = `eq_${"a".repeat(43)}`;
const LOCAL = "http://localhost:3000";
const CLI = fileURLToPath(new URL("../../cli/ecoquery.mjs", import.meta.url));
const CLI_PACKAGE_JSON = new URL("../../cli/package.json", import.meta.url);

/** The CLI commands the prompt tells an agent to run. */
const COMMANDS_USED = [
	"login",
	"install claude-code",
	"uninstall claude-code",
	"log",
	"mcp",
];

describe(agentSetupPrompt, () => {
	it("fills in the token and the site's MCP endpoint", () => {
		const prompt = agentSetupPrompt({ origin: SITE_URL, token: TOKEN });
		expect(prompt).toContain(`ecoquery login ${TOKEN}\n`);
		expect(prompt).toContain(`URL: ${SITE_URL}/mcp`);
		expect(prompt).toContain(`Authorization: Bearer ${TOKEN}`);
		expect(prompt).toContain(`ECOQUERY_TOKEN=${TOKEN} instead`);
		expect(prompt).toContain("Settings → Agents on ecoquery.eu.");
	});

	it("leaves the site out of the CLI commands, which default to it", () => {
		const prompt = agentSetupPrompt({ origin: SITE_URL, token: TOKEN });
		expect(prompt).not.toContain("--url");
		expect(prompt).not.toContain("ECOQUERY_URL");
	});

	it("points the CLI at any other site, such as a dev server", () => {
		const prompt = agentSetupPrompt({ origin: LOCAL, token: TOKEN });
		expect(prompt).toContain(`ecoquery login --url ${LOCAL} ${TOKEN}\n`);
		expect(prompt).toContain(
			`ECOQUERY_TOKEN=${TOKEN} and ECOQUERY_URL=${LOCAL}`
		);
		expect(prompt).toContain(`URL: ${LOCAL}/mcp`);
		expect(prompt).toContain("Settings → Agents on localhost:3000.");
		expect(prompt).not.toContain(SITE_URL);
	});

	it("names every tool the MCP server offers", async () => {
		const reply = await handleMcpMessage(
			{ jsonrpc: "2.0", id: 1, method: "tools/list" },
			{
				log: vi.fn<McpTools["log"]>(),
				footprint: vi.fn<McpTools["footprint"]>(),
				export: vi.fn<McpTools["export"]>(),
			}
		);
		const result = reply && "result" in reply ? reply.result : null;
		const names = (result as { tools: { name: string }[] }).tools.map(
			(t) => t.name
		);
		const prompt = agentSetupPrompt({ origin: SITE_URL, token: TOKEN });
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) {
			expect(prompt).toContain(name);
		}
	});

	it("installs the published CLI and runs only commands it has", () => {
		const { name } = JSON.parse(readFileSync(CLI_PACKAGE_JSON, "utf-8"));
		expect(CLI_PACKAGE).toBe(name);

		const help = execFileSync(process.execPath, [CLI, "help"], {
			encoding: "utf-8",
		});
		const prompt = agentSetupPrompt({ origin: SITE_URL, token: TOKEN });
		for (const command of COMMANDS_USED) {
			expect(help).toContain(`ecoquery ${command} `);
			expect(prompt).toMatch(
				new RegExp(`(ecoquery|${CLI_PACKAGE}) ${command}[ \`\\n]`, "u")
			);
		}
	});
});
