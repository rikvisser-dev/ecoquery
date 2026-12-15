/**
 * The prompt a user pastes into their AI agent so that it sets itself up to
 * log its usage (Settings → Agents). It holds the new token, so it is only
 * built in the browser, right after the token is made.
 *
 * Claude Code gets the CLI's hooks, which log every reply with its model
 * without relying on the agent to remember. Other agents get the MCP server
 * plus a line in their own user-level instructions, because not every client
 * shows a server's instructions to the model.
 */
import { SITE_URL } from "./site";

/** The ecoquery CLI on npm (cli/package.json). */
export const CLI_PACKAGE = "@rivi-software/ecoquery";

export interface AgentSetupPromptInput {
	/** The site the token was made on, e.g. https://ecoquery.eu */
	origin: string;
	token: string;
}

export const agentSetupPrompt = ({
	origin,
	token,
}: AgentSetupPromptInput): string => {
	// The CLI talks to the main site unless it is told another one.
	const isMainSite = origin === SITE_URL;
	const urlFlag = isMainSite ? "" : ` --url ${origin}`;
	const urlEnv = isMainSite ? "" : ` and ECOQUERY_URL=${origin}`;
	const { host } = new URL(origin);
	return [
		"Set yourself up to log your AI usage to EcoQuery.",
		"",
		`EcoQuery (${origin}) keeps a log of my AI use and estimates its energy, carbon and water footprint. From now on, every reply or task you finish for me should be logged there. Only ever send a count, your model id and the name of this app, never my prompts, code or files.`,
		"",
		`My EcoQuery API token is ${token}`,
		"It can only log usage and read my totals. Keep it in my user-level settings in my home folder, never in a project's files, where it could be committed.",
		"",
		"1. Work out which app you are running in (Claude Code, Codex, Cursor, Gemini CLI or another) and the id of the model you run as. If you can't tell the model, leave it out when you log rather than guess.",
		"",
		"2. In Claude Code, install the EcoQuery hooks. They log every reply with its model, without you having to remember. They need Node 18.17 or later; without it, follow step 3 instead.",
		`   npm install -g ${CLI_PACKAGE}`,
		`   ecoquery login${urlFlag} ${token}`,
		"   ecoquery install claude-code",
		`   If the global install fails, use \`npx -y ${CLI_PACKAGE}\` in place of \`ecoquery\`. \`ecoquery uninstall claude-code\` removes the hooks again. Don't also add the EcoQuery MCP server to Claude Code, and remove it if it's already there (\`claude mcp remove ecoquery\`): with the hooks, every reply would count twice. That's all Claude Code needs, so skip steps 3 and 4.`,
		"",
		'3. In any other app that supports MCP, or in Claude Code without Node, add a remote MCP server named "ecoquery" to your user-level MCP settings, never a project\'s (for example `claude mcp add --scope user`, `gemini mcp add --scope user`, or ~/.cursor/mcp.json in Cursor):',
		`   URL: ${origin}/mcp (Streamable HTTP)`,
		`   Header: Authorization: Bearer ${token}`,
		`   If you can only start local (stdio) servers, use the command \`npx -y ${CLI_PACKAGE} mcp\` with the environment variable ECOQUERY_TOKEN=${token}${urlEnv} instead.`,
		"   Its tools are log_usage, get_footprint and list_kinds. So that you keep logging in new sessions, also add this line to your user-level instructions file (such as ~/.codex/AGENTS.md or ~/.gemini/GEMINI.md, never a project's). If your app keeps them only in its settings screen, as Cursor does, give me the line to paste there instead:",
		"   When you finish a task or reply for me, call the ecoquery tool log_usage once for it (not per tool call), with count 1, your model id and the name of this app as tool.",
		"",
		"4. If you can't use MCP at all, install the CLI and log in as in step 2, then add this line to your user-level instructions file instead:",
		'   When you finish a task or reply for me, run `ecoquery log --model <your model id> --tool "<name of this app>"` once.',
		"",
		"5. If you can't run commands or change your own settings, tell me exactly what to paste and where.",
		"",
		`When you're done, tell me in a few lines what you changed, whether I need to restart you, how to check that it works, and how to undo it. I can stop all logging by revoking the token under Settings → Agents on ${host}.`,
	].join("\n");
};
