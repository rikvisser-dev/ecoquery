# @rivi-software/ecoquery

The `ecoquery` command: log AI usage to [EcoQuery](https://ecoquery.eu) from a terminal, a script or an agent, import your ChatGPT or Claude history, export everything again, and see its estimated energy, carbon and water footprint.

One file, no dependencies, Node 18.17 or later. EcoQuery and this CLI are created and operated by [RIVI Software](https://rivi.software).

## Set up

1. Sign in at [ecoquery.eu](https://ecoquery.eu) and make an API token under **Settings → Agents**.
2. Install and save it:

   ```sh
   npm install -g @rivi-software/ecoquery
   ecoquery login          # paste the token when asked
   ```

   `npx @rivi-software/ecoquery …` works too, but a global install keeps the Claude Code hook fast, because it doesn't check the registry after every reply.

   The token is stored in `~/.config/ecoquery/config.json`, readable only by you. `ECOQUERY_TOKEN` overrides it.

## Log Claude Code automatically

```sh
ecoquery install claude-code
```

This adds `Stop` and `SubagentStop` hooks to `~/.claude/settings.json`. After each reply, Claude Code logs one long or reasoning prompt and the model it used. Only the model name is sent, never the conversation.

The hook reads the model from the session's transcript. Sessions that keep no transcript (`claude -p --no-session-persistence`, which many SDK apps run) are logged with the model Claude Code was started with, from `--model` or `ANTHROPIC_MODEL`. If neither names one, the reply is logged without a model. The hook never prints anything or fails the session. `ecoquery uninstall claude-code` removes it.

## Import your ChatGPT or Claude history

Ask ChatGPT (Settings → Data controls → Export data) or Claude (Settings → Privacy → Export data) for a data export, then:

```sh
ecoquery import ~/Downloads/your-export.zip
```

The zip, its `conversations.json` or the folder it was unzipped into all work. The export is read on your computer and only the number of responses per day and model is sent, never the messages. `--dry-run` shows what would be sent without sending it.

Exports are cumulative, so importing from the same app again replaces the earlier import. `ecoquery imports` lists your imports and `ecoquery imports remove chatgpt` (or `claude`) deletes one.

## Export your data

```sh
ecoquery export --output ecoquery-data.json
ecoquery export --output ecoquery-usage.csv
```

JSON holds your entries, imports and settings; CSV has one row per entry. Without `--output` it prints to the terminal. `--from` and `--to` (YYYY-MM-DD) limit the entries to a range.

## Let any agent log its own work (MCP)

Clients that support remote MCP servers can connect straight to `https://ecoquery.eu/mcp` with the header `Authorization: Bearer <token>`:

```sh
claude mcp add --transport http ecoquery https://ecoquery.eu/mcp --header "Authorization: Bearer eq_…"
```

For clients that only start local servers, use the stdio bridge:

```json
{
	"mcpServers": {
		"ecoquery": {
			"command": "npx",
			"args": ["-y", "@rivi-software/ecoquery", "mcp"]
		}
	}
}
```

The tools are `log_usage`, `get_footprint`, `export_usage` and `list_kinds`. The stdio server adds `import_chat_export`, which imports an export file on your computer the same way `ecoquery import` does, so an agent can do it without reading your conversations.

## Commands

```text
ecoquery login [--url URL]       Save an API token
ecoquery logout                  Forget it
ecoquery whoami                  Show the site and token in use
ecoquery log [options]           Log usage. Every option is optional:
    --count N  --model ID  --kind KIND  --tool NAME  --note TEXT  --date YYYY-MM-DD
ecoquery footprint [--days N]    Totals for the last N days (default 30)
ecoquery kinds                   Kinds of usage and their energy per use
ecoquery import FILE [--dry-run] Import a ChatGPT or Claude data export
ecoquery imports                 List your imports
ecoquery imports remove APP      Delete your chatgpt or claude import
ecoquery export [options]        Everything stored about your usage:
    --format json|csv  --from YYYY-MM-DD  --to YYYY-MM-DD  --output FILE
ecoquery install claude-code     Log every Claude Code reply
ecoquery uninstall claude-code   Stop doing that
ecoquery mcp                     MCP server over stdio
```

`--json` gives machine-readable output for `log`, `footprint`, `kinds`, `import` and `imports`.

```sh
$ ecoquery log --model gpt-5 --tool Codex
Logged 1 × long or reasoning prompt (gpt-5) for Codex on 2026-12-15. About 14.4 Wh (published range 4.43 Wh–32.4 Wh), 8 g CO₂ and 82 ml of water.
```

Estimates come from published figures, with ranges. See [how they are worked out](https://ecoquery.eu/methodology).

## License

[PolyForm Shield 1.0.0](LICENSE.md). Copyright 2026 RIVI Software.
