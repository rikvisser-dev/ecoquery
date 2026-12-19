<p align="center">
  <a href="https://ecoquery.eu"><img src=".github/readme/globe.gif" width="190" height="190" alt="A dithered Earth turning, with a satellite in orbit"></a>
</p>

<h1 align="center">EcoQuery</h1>

<p align="center">
  <strong>What does a prompt cost the planet?</strong><br>
  The energy, carbon and water behind AI, with ranges and sources.
</p>

<p align="center">
  <a href="https://ecoquery.eu"><strong>ecoquery.eu</strong></a> ·
  <a href="https://ecoquery.eu/methodology">Methodology</a> ·
  <a href="https://ecoquery.eu/data">Data</a> ·
  <a href="https://ecoquery.eu/reduce">Using less</a> ·
  <a href="https://www.npmjs.com/package/@rivi-software/ecoquery">CLI</a>
</p>

<p align="center">
  <a href="https://scorecard.dev/viewer/?uri=github.com/rivi-software/ecoquery"><img src="https://api.scorecard.dev/projects/github.com/rivi-software/ecoquery/badge" alt="OpenSSF Scorecard"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0-0e3b2e?labelColor=f1efe4" alt="Code licence: AGPL-3.0"></a>
  <a href="#the-dataset"><img src="https://img.shields.io/badge/dataset-CC_BY_4.0-0e3b2e?labelColor=f1efe4" alt="Dataset licence: CC BY 4.0"></a>
  <a href="https://www.npmjs.com/package/@rivi-software/ecoquery"><img src="https://img.shields.io/npm/v/@rivi-software/ecoquery?label=cli&color=0e3b2e&labelColor=f1efe4" alt="CLI version on npm"></a>
</p>

## What you can do with it

|  |  |
| --- | --- |
| **See the bill** | [The home page](https://ecoquery.eu) works out what a short prompt, a chat, a long reasoning prompt, an image or a video costs in energy, carbon and water, with the published low and high beside every estimate. |
| **Check the working** | [Methodology](https://ecoquery.eu/methodology) shows every assumption and the source behind it. |
| **Use the data** | [Data](https://ecoquery.eu/data) lists 369 published figures from 224 documents, each with the sentence it came from. Search it, filter it, or download it as JSON or CSV under CC BY 4.0. |
| **Use less** | [Using less](https://ecoquery.eu/reduce) ranks the habits that save the most, biggest saving first. |
| **Track your own footprint** | Sign in to log your usage, connect an AI agent so it logs its own work, and import your ChatGPT or Claude history. The dashboard shows your footprint over time, with tips worked out from what you actually use. |

Your chat history stays yours: the [CLI](#agents-the-cli-and-mcp) reads an export on your own computer and sends only counts per day and model. No conversation passes through the server or a model.

## How the numbers are made

- **Read at the source.** Every figure in the dataset carries the exact sentence it came from, what the source counted, and what it leaves out.
- **Ranges, not single numbers.** Each estimate shows the figure used with the published low and high. Where sources disagree, both sides stay.
- **Company figures need company.** Self-reports from AI companies are marked, and never stand alone: each is paired with an independent figure.
- **When unsure, count it.** Where it's unclear which source is right, the typical case uses the higher figure, and the most extreme setup goes in the high end. Training and the water used to make electricity both count, and carbon follows the grid where the electricity is used.

Read more on [the methodology page](https://ecoquery.eu/methodology), or in [The dataset](#the-dataset) below.

## How it fits together

<p align="center">
  <img src=".github/readme/data-centre.gif" width="100%" alt="A data centre at night, with blinking server lights and steam rising from cooling towers">
</p>

EcoQuery is one [TanStack Start](https://tanstack.com/start) app on Cloudflare Workers, with D1 databases in the EU (via Drizzle ORM), Better Auth (email and password, or GitHub) and Tailwind. People reach it from a browser; agents reach it through MCP, the HTTP API or the CLI.

```mermaid
flowchart LR
  browser["Browser"] --> worker
  agent["AI agent"] -- "MCP" --> worker
  cli["ecoquery CLI"] -- "HTTP API" --> worker
  export[("Chat export")] -. "read locally, daily counts only" .-> cli
  worker["Cloudflare Worker<br/>TanStack Start"] --> primary[("D1 primary<br/>accounts, tokens")]
  worker --> shards[("D1 shards 1–3<br/>usage")]
  worker -- "/ingest" --> posthog["PostHog"]
  worker -- "contact form" --> supsys["Supsys"]
```

EcoQuery is created and operated by [RIVI Software](https://rivi.software). The name and contact details shown on the site live in `OPERATOR` in `src/lib/site.ts`.

## Contents

- [Contributing](#contributing)
- [Local development](#local-development) and [Checks](#checks)
- [Production](#production) and [D1 notes](#d1-notes)
- [Agents, the CLI and MCP](#agents-the-cli-and-mcp)
- [The dataset](#the-dataset)
- [Data on signed-in pages](#data-on-signed-in-pages), [Signing in with GitHub](#signing-in-with-github), [Setup wizard](#setup-wizard)
- [Analytics](#analytics)
- [Structure](#structure)
- [Security](#security), [Code of conduct](#code-of-conduct), [License](#license)

## Contributing

Fixes, sources and ideas are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) for how to report a bug, correct a figure or open a pull request. Good places to start are issues labelled [`good first issue`](https://github.com/rivi-software/ecoquery/labels/good%20first%20issue) and [`help wanted`](https://github.com/rivi-software/ecoquery/labels/help%20wanted).

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars   # then set BETTER_AUTH_SECRET (npx -y @better-auth/cli secret) and the GitHub app's keys
npm run db:migrate:local         # applies drizzle/*.sql and drizzle-shard/*.sql to local D1s in .cloudflare/
npm run dev                      # http://localhost:3000, running in workerd
```

Signing in with GitHub locally needs a GitHub OAuth app of its own (GitHub → Settings → Developer settings → OAuth Apps), with homepage `http://localhost:3000` and callback URL `http://localhost:3000/api/auth/callback/github`. Put its client ID and a client secret in `.dev.vars` as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

The contact form needs `TURNSTILE_SECRET` in `.dev.vars`: the secret of the "EcoQuery contact form" Turnstile widget (Cloudflare dashboard → Turnstile), which allows `localhost` as well as the production domain. Cloudflare's always-pass test keys don't work here, because their tokens claim to come from `example.com` and the server checks the hostname.

## Production

The site runs on Cloudflare Workers with a D1 database (EU jurisdiction), managed with the `cf` CLI. Configuration is in `cloudflare.config.ts`.

- **Address:** https://ecoquery.eu. `www.ecoquery.eu`, `ecoquery.nl` and `www.ecoquery.nl` are attached to the same Worker and redirect there (`src/start.ts`).
- **Deploy:** merging to `main` deploys through Workers Builds, which runs `npx cf build` and then `npm run deploy:prebuilt`. To deploy by hand, sign in with `npx cf login` and run `npm run deploy`. Both apply pending D1 migrations first, so new code never goes live before its tables exist, and nothing is deployed if a migration fails. The Workers Builds API token needs D1 Edit for this (its default permissions don't include D1).
- **Database changes:** edit `src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate:local`. The next deploy applies them to production while the previous version is still live, so add tables and columns rather than dropping or renaming them in the same change. Preview builds (`npx cf previews deploy`) use the production databases and don't migrate, so a preview can't use a table its branch adds until that branch is deployed.
- **Secrets:** `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `TURNSTILE_SECRET` (the contact form widget's secret) and `SUPSYS_FORMS_TOKEN` (Supsys's forms API token) are stored on the Worker. Deploys keep them, and refuse to run while one is missing. To rotate the auth secret: `npx cf workers secrets update BETTER_AUTH_SECRET --script-name ecoquery` (this signs everyone out).
- **GitHub sign-in:** production uses its own GitHub OAuth app, with homepage `https://ecoquery.eu` and callback URL `https://ecoquery.eu/api/auth/callback/github`. Its keys are the two `GITHUB_` secrets.
- **Email:** password-reset links are sent from `no-reply@ecoquery.eu` through Cloudflare Email Service (the `EMAIL` binding). In local development the email is written to `.cloudflare/tmp/email/` and its path is printed in the dev server log.
- **Contact form:** `/contact` hands each message to Supsys, RIVI Software's support system (`apps/supsys` in rivi-monorepo), through its forms API (`POST https://supsys.rivi.software/api/forms`, `src/lib/supsys.ts`), the way rivi.software's contact form does. Supsys opens a conversation with the visitor as its contact, named "EcoQuery", and the team replies from there. The `SUPSYS_FORMS_TOKEN` secret holds the same value as Supsys's `FORMS_API_TOKEN`. Privacy requests skip the forms API, which only opens conversations on the support inbox: they are emailed to `privacy@rivi.software`, Supsys's Privacy mailbox. So is any message when the token is empty (local development) or Supsys doesn't take it, to `support@rivi.software`: from `no-reply@ecoquery.eu` with the visitor as Reply-To (`src/lib/contact-form.ts`). Nothing is stored on this site. A Cloudflare Turnstile widget ("EcoQuery contact form", managed, shown only when it needs a click) guards the form: the server checks each token with Siteverify and accepts it only for the `contact` action on its own hostname (`localhost` in development, `ecoquery.eu` in production). Turnstile's script loads on `/contact` only.
- **Rate limiting:**
  - Sign-in and account endpoints: Better Auth counts attempts per IP address in the `rate_limit` table: 10 sign-ins a minute, 5 sign-ups a minute, 3 reset requests per 5 minutes (`src/lib/auth.ts`).
  - Every request: 300 a minute per IP address, answered with `429` past that (`REQUEST_LIMITER`).
  - Writes (logging, imports, deletes, settings), from the dashboard or with an API token: 30 a minute per user (`WRITE_LIMITER`).
  - Contact form messages: 3 a minute per IP address (`CONTACT_LIMITER`).
  - The last three use Cloudflare's rate-limit bindings (`cloudflare.config.ts`, `src/server/rate-limit.ts`). They count per Cloudflare location, cost no database writes, and only apply when the `cf-connecting-ip` header is present, so local requests aren't counted by IP.
- **`BETTER_AUTH_URL`** is set in `cloudflare.config.ts`: localhost in development, the production address otherwise.

### D1 notes

- Reads can come from read replicas. Each request uses one D1 session, and its bookmark is kept in the `d1-bookmark` cookie, so visitors always see their own writes (`src/db/replication.ts`). Replication is turned on per database with `cf d1 edit <id> --read-replication-mode auto`.
- Usage data (`usage_entry`, `chat_import`, `user_settings`) is sharded by user over four databases. Shard 0 is the primary `DB`, which also holds auth and every user from before sharding. Shards 1–3 are `USAGE_SHARD_1`–`3`, and new sign-ups are spread over them. A user's shard is stored in `user.shard`. Routing is in `src/db/shard-routing.ts` and `src/db/shards.ts`. Shards have no `user` table, so account deletion clears the shard first (`deleteUsageData`). Shard migrations are generated into `drizzle-shard/`, and `db:generate` and `db:migrate:*` cover every database.
- D1 has no interactive transactions. Multi-statement writes use `db.batch([...])`, which is atomic.
- D1 caps bound parameters at 100 per statement, so bulk inserts are chunked (`ROWS_PER_INSERT` in `src/server/agent.ts`).
- Imports are stored as monthly totals per kind and model to keep row counts small.

## Agents, the CLI and MCP

Signed-in users make API tokens under **Settings → Agents**. A token can log usage, import chat exports, and read and export the owner's usage, nothing else: it can't see or change the account. Only a SHA-256 hash is stored (`api_token` table, `src/lib/api-token.ts`). Tokens live in the primary database with the auth tables. A request looks up the token's owner and their shard, and reads and writes usage there (`src/server/agent.ts`). Replicas can lag a few seconds behind a new token, so a token a replica doesn't know is looked up again on the primary.

Right after a token is made, Settings and the setup wizard show a prompt to paste into an agent, with the token filled in (`src/lib/agent-setup-prompt.ts`). The agent then sets itself up: Claude Code installs the CLI's hooks; other agents add the MCP server to their user-level settings, plus a line in their user-level instructions to call `log_usage`, because not every client shows a server's instructions to the model. Its test checks that the prompt names every MCP tool and only runs CLI commands that exist, so update the prompt when either changes.

| Way in | Where | What it's for |
| --- | --- | --- |
| MCP server | `POST /mcp` (`src/routes/mcp.ts`, protocol in `src/lib/mcp.ts`) | Any MCP client. Streamable HTTP, stateless, JSON replies only. Tools: `log_usage`, `get_footprint`, `export_usage` (CSV or JSON, the newest 1,000 entries at most) and `list_kinds`. The server's instructions ask the agent to log once per finished task, and to import chat exports through the CLI rather than read them. |
| HTTP API | `POST /api/v1/usage`, `GET /api/v1/footprint?days=30`, `GET`/`POST`/`DELETE /api/v1/imports`, `GET /api/v1/export?format=json\|csv&from=&to=`, `GET /api/v1/kinds` (public) | Scripts, the CLI and agents without MCP. Bearer token in `Authorization`. |
| CLI | `cli/ecoquery.mjs`, published to npm as [`@rivi-software/ecoquery`](https://www.npmjs.com/package/@rivi-software/ecoquery) (command: `ecoquery`) and also served at `/cli.mjs` | One file, no dependencies, Node 18+. `login`, `log`, `footprint`, `kinds`, `import`, `imports`, `export`, `mcp` (stdio bridge to `/mcp`, which adds a local `import_chat_export` tool), and `install claude-code`, which adds `Stop` and `SubagentStop` hooks so Claude Code logs each reply with its model and no prompting. |

Rules (`src/lib/agent-log.ts`):

- Every field is optional. With no kind, a text model's turn counts as a long or reasoning prompt, because agent turns read long contexts and chain tool calls. Image and video models keep their own kinds.
- Reports without a note are added to one row per day, tool, kind and model (`source = 'agent'`), so a busy agent writes one row a day. The update and the insert-if-missing run in one D1 batch.
- Writes count against `WRITE_LIMITER` (30 a minute per user), like dashboard writes.

### Chat imports and exports

The site has no upload or download for usage data: imports and exports go through the CLI and MCP.

- `ecoquery import <file>` reads a ChatGPT or Claude data export (the zip, its `conversations.json`, or the folder it was unzipped into) on the user's computer and posts only counts per day and model to `POST /api/v1/imports`. The CLI holds no model catalogue: it sends model names as the export writes them, and the server tidies them up and picks each kind (`src/lib/chat-import.ts`). Its zip reader is part of the one file, so the CLI keeps no dependencies, and it reads ZIP64, which exports over 4 GB use.
- Importing the same app again replaces the earlier import in one D1 batch, since exports are cumulative. `ecoquery imports` lists imports and `ecoquery imports remove chatgpt` deletes one.
- The stdio bridge (`ecoquery mcp`) answers an extra tool, `import_chat_export`, itself, because only code on the user's computer can read the file. The remote server's instructions point agents to that tool or to the CLI, and tell them never to open an export, so the conversations never pass through a model.
- `ecoquery export` and the `export_usage` MCP tool read `GET /api/v1/export` and `exportUsage` in `src/server/agent.ts`; `src/lib/usage-export.ts` writes the JSON and CSV. The MCP tool returns the newest 1,000 entries, leaving out a day the limit cuts through, and says which `to` date gets the next ones.

Try it locally with `ECOQUERY_URL=http://localhost:3000 node cli/ecoquery.mjs login`. To publish a new CLI version, bump `version` in `cli/package.json` and `VERSION` in `cli/ecoquery.mjs` (a test checks they match), then run `npm publish` in `cli/`.

## The dataset

`src/data/ai-impact.json` holds 369 published figures from 224 documents on AI's energy, carbon and water use, each with its source, the sentence it came from, what the source counted, and who published it (company self-reports are marked). It is served at `/data`, `/data.json` and `/data.csv`, under CC BY 4.0 (`DATASET_LICENSE` in `src/lib/site.ts`, stated in the terms, the JSON, the CSV's `Link` header and the dataset's structured data).

On `/data`, visitors can search the figures (every word must appear in the metric, subject, quote, publisher, source title, topic or kind of publisher, accents ignored), narrow them to one topic, and hide company self-reports. The choices go into the address (`?q=…&topic=…&selfReports=hidden`, replacing the history entry rather than adding one), so a filtered view can be shared; the canonical link stays `/data`. The filtering is in `src/lib/dataset-filter.ts`. Wide screens list the topics beside the figures, with counts that follow the search; phones use a topic menu instead.

The estimation model in `src/lib/impact.ts` cites dataset records by id through `basis` fields, and tests fail if a cited record is missing or a grid or water factor drifts from its source. To add or correct a figure, edit the JSON and run `npm test`.

Models (`src/lib/models.ts`) do not get their own coefficients: each is sorted into one of those kinds, by catalogue or by name, and links to a dataset record where a per-model figure is published. The Insights tab (`src/lib/insights.ts`) works out tips and savings from a user's own usage with the same coefficients. The steps under each tip are worded for what the user mainly uses AI for (`src/lib/role.ts`, `src/lib/advice.ts`): their choice on the Insights page, stored in `user_settings.role`, or else what their usage points to. Turns logged by agents count as reasoning prompts whichever model ran them, so tips for them count fewer turns, never a lighter model.

## Data on signed-in pages

Signed-in pages read and write through TanStack Query. Query keys, query and mutation options and the query client are in `src/lib/queries.ts`.

- Route loaders fill the cache with `ensureQueryData` and return nothing, and components read it with `useSuspenseQuery`. A server render sends its queries along with the page (`setupRouterSsrQueryIntegration` in `src/router.tsx`), so the browser doesn't fetch them again.
- Data counts as fresh for 30 seconds. After that a page shows the cached data at once and refetches in the background, as it also does when the browser tab regains focus.
- Each write is a mutation that lists the queries it changes in `meta.invalidates`. The ones on screen refetch before the mutation counts as done, so a button stays pending until the page shows the result. The rest are dropped, so no tab shows data from before the write. Failed writes go to PostHog, which drops the browser's copies of errors the server already handled (`src/lib/server-error.ts`), so only failures the browser alone saw, such as a lost connection, add a report.
- Keys include the user's id, and signing out clears the cache, so one account's data never shows for the next person on the same browser.
- The session stays in the router context (`beforeLoad` in `src/routes/__root.tsx`). `router.invalidate()` reloads it after signing out and after a name change. Signing in or up only navigates: every navigation runs the root `beforeLoad` again, and invalidating there would also rerun the sign-in page's redirect for signed-in visitors, which raced the navigation and could send people to `/dashboard` instead.

## Signing in with GitHub

Better Auth's GitHub provider (`src/lib/auth.ts`) asks for `read:user` and `user:email`, which give the name and email addresses.

- **New accounts:** "Continue with GitHub" on `/login` or `/signup` opens an account when no account has the GitHub email, and sends it to the setup wizard. GitHub's email must be verified there; otherwise the sign-up is refused (`src/lib/oauth-accounts.ts`), so nobody can open an account under an address they don't own.
- **Existing accounts:** a GitHub sign-in never joins an account by email (`disableImplicitLinking`), because sign-ups with a password don't verify their email, and whoever made that account may not own the address. Signed-in users connect GitHub under **Settings → Account**, and its verified email must match the account's.
- **Kept:** the GitHub account number (`account.account_id`). Database hooks blank the OAuth tokens, as nothing calls GitHub after sign-in, and the avatar URL isn't stored.
- **Without a password:** Settings offers to email a link that sets one (the password-reset flow adds a password to an account that has none). Deleting the account then needs a session from the last day (Better Auth's `freshAge`). An older session signs in with GitHub again and comes back to `/settings?next=delete-account`. GitHub can only be disconnected while the account has a password (`src/server/sign-in-methods.ts`).
- **Errors:** GitHub sends the browser back with `?error=<code>`, which `src/lib/github-errors.ts` puts into words. A flow that can't tell where it came from returns to `/login`.

## Setup wizard

New accounts land in `/welcome` (`src/routes/_authed/welcome.tsx`, steps in `src/lib/onboarding.ts`): connect an agent, import chat history, then pick a grid and a monthly budget, ending on a summary. Each step has its own `?step=`, so Back and Forward work, and every step can be skipped. Nothing records finishing it: until the first usage arrives, the empty Overview's agent and import buttons open its steps.

- The agent step makes a token and shows the setup prompt. It then asks every 3 seconds whether the token has been used and whether new usage has arrived, so it can say when the agent connects and when its first usage is in. Asking pauses while the tab is hidden and stops after 10 minutes, with a button to look again.
- The token is kept in memory while the wizard is open, so the history step can show it for `ecoquery login`. Leaving the wizard forgets it, as in Settings.
- The grid and budget fields and the agent setup (token, prompt, setups by hand) are the ones Settings shows: `src/components/estimate-fields.tsx` and `AgentSetup` in `src/components/agent-tokens.tsx`.

## Analytics

PostHog gets pageviews, clicks, dead clicks (clicks that changed nothing), heatmaps, web vitals, errors and, where people allow them, session recordings from the browser (`src/lib/analytics.ts`), and errors from the Worker (`src/server/error-reporting.ts`), through our own `/ingest` (`src/server/posthog-proxy.ts`). The browser never loads code from PostHog: error tracking, web vitals, dead clicks and the recorder are bundled.

- **People:** signed in, the browser identifies the person by account id, with `name`, `email` and `signed_up_at` (`setPerson`), so every event after that is theirs. Signing out, or ticking **Keep my analytics anonymous** under **Settings → Privacy** (`user.analytics_anonymous`), resets PostHog in that browser; the answer about recordings is kept. Visitors are never identified.
- **Cookies and recordings:** PostHog runs in `cookieless_mode: "on_reject"` with `opt_out_capturing_by_default`, so until someone answers the recordings banner (`src/components/recordings-banner.tsx`) the site is cookieless and still counts them. Allowing recordings (`opt_in_capturing`) stores PostHog's ids in a cookie and local storage and starts recording; saying no stores only the answer. The privacy page and Settings let people change it. Recordings mask every input, mask all text once signed in (`maskReplayText`), and leave out `NO_CAPTURE` elements. Recording must also be on in the PostHog project's settings, which the browser reads from PostHog's remote config.
- **No feature flags:** `advanced_disable_feature_flags` keeps the `/flags` request from being sent, as it carries the first page's full URL, which `before_send` never sees. Remote config (`/array/<key>/config`) names only the project.
- **From the Worker:** usage logged with an API token (`/api/v1/usage` and the MCP `log_usage` tool, with `via`), and chat imports added and removed, are sent as `usage_logged`, `chat_imported` and `chat_import_removed` with the account id as distinct id (`src/server/person-analytics.ts`). For anonymous accounts they get a fresh id and no person.

The MCP endpoint reports to [PostHog MCP Analytics](https://posthog.com/docs/mcp-analytics) (`src/server/mcp-analytics.ts`, through `@posthog/mcp`'s `PostHogMCP`): `$mcp_initialize`, `$mcp_tools_list`, `$mcp_tool_call` and `$mcp_unknown_tool`, tied to the token's owner unless they keep their analytics anonymous.

- Tool calls carry the tool, duration and whether it failed, never the arguments or the result. Bad arguments and rate limits are labelled `validation` and `rate_limited` in `$mcp_error_type`, with the message the agent got. Any other failure is a bug and also goes to Error Tracking as an `$exception`, with its stack.
- The tools are listed unchanged: no `context`, `llm_model` or `conversation_id` arguments, since those ask the agent about the user's work.
- Sessions come from a token the server hands out as `Mcp-Session-Id` at initialize. It holds a random session id and the client's name and version, and clients send it back on every request (the CLI's stdio relay does too). Clients that don't get a session per request.

- Every event has an `audience` property: `signed_in` or `visitor`, and on the Worker's error reports also `agent` for requests with an API token (`src/lib/audience.ts`). The root route keeps the browser's in step with the session; signing in and out set it straight away, so the page they lead to counts right. Break insights down by `audience` to compare the two.
- The site's own events carry choices picked from a list and counts, never text someone typed: `signed_up` and `signed_in` (with `method`), `signed_out` and `account_deleted` from the auth pages and Settings, and one per write in `src/lib/queries.ts`, named in its `meta.event` and sent once it succeeds, with `meta.eventProperties` worked out from its variables (`usage_logged` with `source`, `kind`, `count`, `tool` and `model` from `src/lib/usage-event.ts`, where anything outside the site's lists becomes `other`; `role_saved` with `role`; `usage_entry_deleted`, `usage_cleared`, `settings_saved`, `api_token_created`, `api_token_revoked`, `github_disconnected`). Also `setup_step_viewed` (with `step`, as pageviews lose `?step=`), `setup_copied` (which setup block was copied, never its text), `dataset_downloaded` (`format`), `shared` (`page` and `via`), `analytics_anonymity_saved` and `recordings_allowed`. Signing in with GitHub leaves through a redirect, so the page it comes back to sends the event: Better Auth returns new accounts to `newUserCallbackURL` and existing ones to `callbackURL`, and each is marked with its event (`?github=signed_up` or `signed_in`, `src/lib/github-sign-in-event.ts`). The root route sends it and takes the mark off the address.
- Every event and Worker error report has a `release` property: the short hash of the commit the build came from (`WORKERS_CI_COMMIT_SHA` on Workers Builds, else `git rev-parse HEAD`, set in `vite.config.ts`). Filter errors by it to see whether a fix has deployed.
- Signed-in tabs send clicks without the clicked element's text (`mask_all_text`), because signed-in pages show names, emails, usage notes and tokens, and a dead click on plain text sends that text. Elements that show such things also carry `NO_CAPTURE` (`ph-no-capture`, `src/lib/analytics.ts`), which keeps clicks, rage clicks and dead clicks on them out of PostHog entirely. Add it to anything new that shows someone's own data.
- URLs lose their query strings, so the setup wizard's `?step=` isn't in them.
- Only the live site sends anything: not `vite dev`, not `vite preview`, not preview deployments on workers.dev. The PostHog project's test-account filter also drops older events from localhost and workers.dev.

## Checks

```bash
npm test          # unit tests for the estimation maths, month helpers, imports and exports, MCP, the CLI (export parsing, zip reading), which writes refresh which queries, and what analytics sends
npm run typecheck
npm run check     # Oxlint + Oxfmt (ultracite check)
npm run build
```

## Structure

| Area | Files |
| --- | --- |
| Public pages | `src/routes/index.tsx` (overview + calculator), `methodology.tsx`, `reduce.tsx` (ways to cut usage), `privacy.tsx`, `terms.tsx` |
| Auth | `src/lib/auth.ts`, `src/lib/oauth-accounts.ts`, `src/routes/api/auth/$.ts`, `src/routes/{login,signup,forgot-password,reset-password}.tsx`, `src/server/sign-in-methods.ts` |
| Protected area | `src/routes/_authed.tsx` (redirects to `/login`), `src/routes/_authed/{dashboard,insights,log,history,settings,welcome}.tsx` |
| Server functions | `src/server/auth.ts` (`getSession`, `requireUser` middleware), `src/server/usage.ts`, `src/server/api-tokens.ts` |
| Data fetching | `src/lib/queries.ts`: query keys, query and mutation options and the query client, wired to the router in `src/router.tsx` |
| Estimation model | `src/lib/impact.ts`: every coefficient and source lives here |
| Chat imports | `cli/ecoquery.mjs` reads exports on the user's computer; only daily counts per model reach the server (`src/routes/api/v1/imports.ts`, `src/lib/chat-import.ts`) |
| Design system | `src/styles.css`: deep green ink on paper, with a lime highlight, an orange wash and a red stamp for warnings; everything square. Fraunces for the hero (it gets heavier as the receipt grows), Bricolage Grotesque for text, Martian Mono for data. `src/components/receipt.tsx`, `src/components/pixel-icon.tsx` |
| Dithered illustrations | `src/lib/dither.ts` (Bayer dithering, noise), `src/lib/dither-scenes.ts` (the frames of the globe, data centre and wind turbines), `src/components/dither-scene.tsx` (draws them on the page). `npm run readme-art` renders the same frames as the GIFs in `.github/readme/` for this README: run it after changing a scene |
| Schema | `src/db/schema.ts`, migrations in `drizzle/` |
| Cloudflare config | `cloudflare.config.ts` (domains, D1 binding `DB`, variables), `src/start.ts` (redirect to the canonical host) |

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md): it says how to report privately (GitHub's private vulnerability reporting, or cybersecurity@rivi.software), what's in scope, and what we promise in return. The site serves the same contacts at `/.well-known/security.txt` (`public/.well-known/security.txt`). Its `Expires` date must be renewed every year: `npm test` fails from a month before it runs out.

## Code of conduct

Everyone who takes part in EcoQuery's issues, pull requests and discussions agrees to the [Contributor Covenant 3.0](CODE_OF_CONDUCT.md). To report a problem, email support@rivi.software.

## License

The site's code is under the [GNU Affero General Public License 3.0](LICENSE) (`AGPL-3.0-only`). You may use, change and share it for any purpose, including running your own copy. If you run a changed copy as a website, you must offer its source code to the people who use it, under the same licence.

The CLI in `cli/` is under the [MIT License](cli/LICENSE), so it can be built into other tools, open or closed.

The dataset is under CC BY 4.0 (see [The dataset](#the-dataset)).

Copyright 2026 RIVI Software.

### Contributor Licence Agreement

Before we merge someone's first pull request, they sign the [Contributor Licence Agreement](CLA.md) by posting the sentence it gives as a comment on the pull request. Contributors keep their copyright and give RIVI Software a licence that includes the right to relicense their work, for example under a commercial licence. Everything already published under AGPL-3.0 or MIT stays available under it.

The `CLA` workflow (`.github/workflows/cla.yml`, logic in `scripts/cla.mjs`) checks every pull request to `main`:

- Everyone who wrote a commit must have signed, matched by GitHub account id, so a renamed account stays signed. Bots and the accounts in `TEAM_LOGINS` are exempt. A commit whose author email isn't linked to a GitHub account fails the check, because nobody can be matched to it.
- The result is a commit status named `CLA`, and one comment on the pull request that asks whoever still has to sign, and is updated as people do. Commenting `recheck` runs it again. In the merge queue it passes, since each pull request was already checked.
- Signatures go to `signatures.json` on the `cla-signatures` branch, which has no shared history with `main` and is created at the first signature. Don't protect that branch: the workflow commits to it with its own token.
- The workflow runs on `pull_request_target`, which has a token that can write even for pull requests from forks. It only ever runs `scripts/cla.mjs` from `main`: never check out or run the pull request's code in it.

The agreement's version is `CLA_VERSION` in `scripts/cla.mjs`. Each signature records the version signed. A new version only covers contributions made after someone signs it.

<p align="center">
  <img src=".github/readme/wind-turbines.gif" width="100%" alt="Wind turbines turning on hills in front of a rising sun">
</p>
