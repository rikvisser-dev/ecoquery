# EcoQuery

The environmental impact of AI: public explainers, plus a signed-in dashboard for tracking your own footprint.

Built with TanStack Start on Cloudflare Workers, D1 (via Drizzle ORM), Better Auth (email/password), and Tailwind. Live at https://ecoquery.eu.

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars   # then set BETTER_AUTH_SECRET (npx -y @better-auth/cli secret)
npm run db:migrate:local         # applies drizzle/*.sql and drizzle-shard/*.sql to local D1s in .cloudflare/
npm run dev                      # http://localhost:3000, running in workerd
```

## Production

The site runs on Cloudflare Workers with a D1 database (EU jurisdiction), managed with the `cf` CLI. Configuration is in `cloudflare.config.ts`.

- **Address:** https://ecoquery.eu. `www.ecoquery.eu`, `ecoquery.nl` and `www.ecoquery.nl` are attached to the same Worker and redirect there (`src/start.ts`).
- **Deploy:** merging to `main` deploys through Workers Builds, which runs `npx cf build` and then `npm run deploy:prebuilt`. To deploy by hand, sign in with `npx cf login` and run `npm run deploy`. Both apply pending D1 migrations first, so new code never goes live before its tables exist, and nothing is deployed if a migration fails. The Workers Builds API token needs D1 Edit for this (its default permissions don't include D1).
- **Database changes:** edit `src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate:local`. The next deploy applies them to production while the previous version is still live, so add tables and columns rather than dropping or renaming them in the same change. Preview builds (`npx cf previews deploy`) use the production databases and don't migrate, so a preview can't use a table its branch adds until that branch is deployed.
- **Secret:** `BETTER_AUTH_SECRET` is stored on the Worker. Deploys keep it. To rotate it: `npx cf workers secrets update BETTER_AUTH_SECRET --script-name ecoquery` (this signs everyone out).
- **Email:** password-reset links are sent from `no-reply@ecoquery.eu` through Cloudflare Email Service (the `EMAIL` binding). In local development the email is written to `.cloudflare/tmp/email/` and its path is printed in the dev server log.
- **Rate limiting:**
  - Sign-in and account endpoints: Better Auth counts attempts per IP address in the `rate_limit` table: 10 sign-ins a minute, 5 sign-ups a minute, 3 reset requests per 5 minutes (`src/lib/auth.ts`).
  - Every request: 300 a minute per IP address, answered with `429` past that (`REQUEST_LIMITER`).
  - Dashboard writes (logging, imports, deletes, settings): 30 a minute per user (`WRITE_LIMITER`).
  - The last two use Cloudflare's rate-limit bindings (`cloudflare.config.ts`, `src/server/rate-limit.ts`). They count per Cloudflare location, cost no database writes, and only apply when the `cf-connecting-ip` header is present, so local requests aren't counted by IP.
- **`BETTER_AUTH_URL`** is set in `cloudflare.config.ts`: localhost in development, the production address otherwise.

### D1 notes

- Reads can come from read replicas. Each request uses one D1 session, and its bookmark is kept in the `d1-bookmark` cookie, so visitors always see their own writes (`src/db/replication.ts`). Replication is turned on per database with `cf d1 edit <id> --read-replication-mode auto`.
- Usage data (`usage_entry`, `chat_import`, `user_settings`) is sharded by user over four databases. Shard 0 is the primary `DB`, which also holds auth and every user from before sharding. Shards 1–3 are `USAGE_SHARD_1`–`3`, and new sign-ups are spread over them. A user's shard is stored in `user.shard`. Routing is in `src/db/shard-routing.ts` and `src/db/shards.ts`. Shards have no `user` table, so account deletion clears the shard first (`deleteUsageData`). Shard migrations are generated into `drizzle-shard/`, and `db:generate` and `db:migrate:*` cover every database.
- D1 has no interactive transactions. Multi-statement writes use `db.batch([...])`, which is atomic.
- D1 caps bound parameters at 100 per statement, so bulk inserts are chunked (`ROWS_PER_INSERT` in `src/server/usage.ts`).
- Imports are stored as monthly totals per kind and model to keep row counts small.

## Logging by agents

Signed-in users make API tokens under **Settings → Agents**. A token can log usage and read totals, nothing else. Only a SHA-256 hash is stored (`api_token` table, `src/lib/api-token.ts`). Tokens live in the primary database with the auth tables. A request looks up the token's owner and their shard, and reads and writes usage there (`src/server/agent.ts`). Replicas can lag a few seconds behind a new token, so a token a replica doesn't know is looked up again on the primary.

Right after a token is made, Settings shows a prompt to paste into an agent, with the token filled in (`src/lib/agent-setup-prompt.ts`). The agent then sets itself up: Claude Code installs the CLI's hooks; other agents add the MCP server to their user-level settings, plus a line in their user-level instructions to call `log_usage`, because not every client shows a server's instructions to the model. Its test checks that the prompt names every MCP tool and only runs CLI commands that exist, so update the prompt when either changes.

| Way in     | Where                                                                                                                                                                          | What it's for                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MCP server | `POST /mcp` (`src/routes/mcp.ts`, protocol in `src/lib/mcp.ts`)                                                                                                                | Any MCP client. Streamable HTTP, stateless, JSON replies only. Tools: `log_usage`, `get_footprint`, `list_kinds`. The server's instructions ask the agent to log once per finished task.                                                         |
| HTTP API   | `POST /api/v1/usage`, `GET /api/v1/footprint?days=30`, `GET /api/v1/kinds` (public)                                                                                            | Scripts and agents without MCP. Bearer token in `Authorization`.                                                                                                                                                                                 |
| CLI        | `cli/ecoquery.mjs`, published to npm as [`@rivi-software/ecoquery`](https://www.npmjs.com/package/@rivi-software/ecoquery) (command: `ecoquery`) and also served at `/cli.mjs` | One file, no dependencies, Node 18+. `login`, `log`, `footprint`, `kinds`, `mcp` (stdio bridge to `/mcp`), and `install claude-code`, which adds `Stop` and `SubagentStop` hooks so Claude Code logs each reply with its model and no prompting. |

Rules (`src/lib/agent-log.ts`):

- Every field is optional. With no kind, a text model's turn counts as a long or reasoning prompt, because agent turns read long contexts and chain tool calls. Image and video models keep their own kinds.
- Reports without a note are added to one row per day, tool, kind and model (`source = 'agent'`), so a busy agent writes one row a day. The update and the insert-if-missing run in one D1 batch.
- Writes count against `WRITE_LIMITER` (30 a minute per user), like dashboard writes.

Try it locally with `ECOQUERY_URL=http://localhost:3000 node cli/ecoquery.mjs login`. To publish a new CLI version, bump `version` in `cli/package.json` and `VERSION` in `cli/ecoquery.mjs` (a test checks they match), then run `npm publish` in `cli/`.

## The dataset

`src/data/ai-impact.json` holds 228 published figures on AI's energy, carbon and water use, each with its source, the sentence it came from, what the source counted, and who published it (company self-reports are marked). It is served at `/data`, `/data.json` and `/data.csv`.

The estimation model in `src/lib/impact.ts` cites dataset records by id through `basis` fields, and tests fail if a cited record is missing or a grid or water factor drifts from its source. To add or correct a figure, edit the JSON and run `npm test`.

Models (`src/lib/models.ts`) do not get their own coefficients: each is sorted into one of those kinds, by catalogue or by name, and links to a dataset record where a per-model figure is published. The Insights tab (`src/lib/insights.ts`) works out tips and savings from a user's own usage with the same coefficients.

## Data on signed-in pages

Signed-in pages read and write through TanStack Query. Query keys, query and mutation options and the query client are in `src/lib/queries.ts`.

- Route loaders fill the cache with `ensureQueryData` and return nothing, and components read it with `useSuspenseQuery`. A server render sends its queries along with the page (`setupRouterSsrQueryIntegration` in `src/router.tsx`), so the browser doesn't fetch them again.
- Data counts as fresh for 30 seconds. After that a page shows the cached data at once and refetches in the background, as it also does when the browser tab regains focus.
- Each write is a mutation that lists the queries it changes in `meta.invalidates`. The ones on screen refetch before the mutation counts as done, so a button stays pending until the page shows the result. The rest are dropped, so no tab shows data from before the write. Failed writes go to PostHog, which drops the browser's copies of errors the server already handled (`src/lib/server-error.ts`), so only failures the browser alone saw, such as a lost connection, add a report.
- Keys include the user's id, and signing out clears the cache, so one account's data never shows for the next person on the same browser.
- The session stays in the router context (`beforeLoad` in `src/routes/__root.tsx`). `router.invalidate()` reloads it after signing in or out and after a name change.

## Checks

```bash
npm test          # unit tests for the estimation maths, month helpers, export parsing, MCP, the CLI and which writes refresh which queries
npm run typecheck
npm run check     # Biome lint + format
npm run build
```

## Structure

| Area                   | Files                                                                                                                                                                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public pages           | `src/routes/index.tsx` (overview + calculator), `methodology.tsx`, `reduce.tsx` (ways to cut usage), `privacy.tsx`                                                                                                                                             |
| Auth                   | `src/lib/auth.ts`, `src/routes/api/auth/$.ts`, `src/routes/{login,signup,forgot-password,reset-password}.tsx`                                                                                                                                                  |
| Protected area         | `src/routes/_authed.tsx` (redirects to `/login`), `src/routes/_authed/{dashboard,insights,log,import,history,settings}.tsx`                                                                                                                                    |
| Server functions       | `src/server/auth.ts` (`getSession`, `requireUser` middleware), `src/server/usage.ts`, `src/server/api-tokens.ts`                                                                                                                                               |
| Data fetching          | `src/lib/queries.ts`: query keys, query and mutation options and the query client, wired to the router in `src/router.tsx`                                                                                                                                     |
| Estimation model       | `src/lib/impact.ts`: every coefficient and source lives here                                                                                                                                                                                                   |
| Chat export parsing    | `src/lib/chat-export.ts`: runs in the browser, only daily counts per model reach the server                                                                                                                                                                    |
| Design system          | `src/styles.css`: carbon-copy palette (indigo ink on cream, canary and pink), Fraunces for the hero (it gets heavier as the receipt grows), Bricolage Grotesque for text, Martian Mono for data. `src/components/receipt.tsx`, `src/components/pixel-icon.tsx` |
| Dithered illustrations | `src/lib/dither.ts` (Bayer dithering, noise), `src/components/dither-scene.tsx` (globe, data centre, wind turbines)                                                                                                                                            |
| Schema                 | `src/db/schema.ts`, migrations in `drizzle/`                                                                                                                                                                                                                   |
| Cloudflare config      | `cloudflare.config.ts` (domains, D1 binding `DB`, variables), `src/start.ts` (redirect to the canonical host)                                                                                                                                                  |

## License

[PolyForm Shield 1.0.0](LICENSE.md). You may use, change and share this code for any purpose except offering a product that competes with it.
