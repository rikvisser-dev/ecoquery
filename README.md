# EcoQuery

The environmental impact of AI: public explainers, plus a signed-in dashboard for tracking your own footprint.

Built with TanStack Start on Cloudflare Workers, D1 (via Drizzle ORM), Better Auth (email/password), and Tailwind. Live at https://ecoquery.eu.

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars   # then set BETTER_AUTH_SECRET (npx -y @better-auth/cli secret)
npm run db:migrate:local         # applies drizzle/*.sql to a local D1 in .cloudflare/
npm run dev                      # http://localhost:3000, running in workerd
```

## Production

The site runs on Cloudflare Workers with a D1 database (EU jurisdiction), managed with the `cf` CLI. Configuration is in `cloudflare.config.ts`.

- **Address:** https://ecoquery.eu. `www.ecoquery.eu`, `ecoquery.nl` and `www.ecoquery.nl` are attached to the same Worker and redirect there (`src/start.ts`).
- **Deploy:** `npm run deploy` (builds and runs `cf deploy`). Sign in first with `npx cf login`.
- **Database changes:** edit `src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate:local` and `npm run db:migrate:remote`.
- **Secret:** `BETTER_AUTH_SECRET` is stored on the Worker. Deploys keep it. To rotate it: `npx cf workers secrets update BETTER_AUTH_SECRET --script-name ecoquery` (this signs everyone out).
- **Email:** password-reset links are sent from `no-reply@ecoquery.eu` through Cloudflare Email Service (the `EMAIL` binding). In local development the email is written to `.cloudflare/tmp/email/` and its path is printed in the dev server log.
- **Rate limiting:** Better Auth counts attempts per IP address in the `rate_limit` table: 10 sign-ins a minute, 5 sign-ups a minute, 3 reset requests per 5 minutes (`src/lib/auth.ts`).
- **`BETTER_AUTH_URL`** is set in `cloudflare.config.ts`: localhost in development, the production address otherwise.

### D1 notes

- D1 has no interactive transactions. Multi-statement writes use `db.batch([...])`, which is atomic.
- D1 caps bound parameters at 100 per statement, so bulk inserts are chunked (`ROWS_PER_INSERT` in `src/server/usage.ts`).
- Imports are stored as monthly totals to keep row counts small.

## The dataset

`src/data/ai-impact.json` holds 158 published figures on AI's energy, carbon and water use, each with its source, the sentence it came from, what the source counted, and who published it (company self-reports are marked). It is served at `/data`, `/data.json` and `/data.csv`.

The estimation model in `src/lib/impact.ts` cites dataset records by id through `basis` fields, and tests fail if a cited record is missing or a grid or water factor drifts from its source. To add or correct a figure, edit the JSON and run `npm test`.

## Checks

```bash
npm test          # unit tests for the estimation maths, month helpers and export parsing
npm run typecheck
npm run check     # Biome lint + format
npm run build
```

## Pull request screenshots

Screenshots and other evidence for a pull request never go into this repository. Upload them with [`gh`](https://cli.github.com) signed in as an account with write access to [`rivi-software/pr-assets-oss`](https://github.com/rivi-software/pr-assets-oss), then paste the Markdown it prints into the pull request or issue:

```bash
npm run -s pr-assets -- before.png after.png
npm run -s pr-assets -- after.png --alt "Dashboard, dark mode"   # one file, its own alt text
```

An image embeds; anything else (a video, a PDF) becomes a link. The asset repository is public, so upload nothing private: no secrets, no personal data, no signed-in screens with real accounts. A weekly job there removes a branch's assets 30 days after its last pull request closed. `scripts/pr-assets.ts` is a copy of the one in `rivi-software/pr-assets-oss`: change it there.

## Structure

| Area | Files |
| --- | --- |
| Public pages | `src/routes/index.tsx` (overview + calculator), `methodology.tsx`, `reduce.tsx` (ways to cut usage), `privacy.tsx` |
| Auth | `src/lib/auth.ts`, `src/routes/api/auth/$.ts`, `src/routes/{login,signup,forgot-password,reset-password}.tsx` |
| Protected area | `src/routes/_authed.tsx` (redirects to `/login`), `src/routes/_authed/{dashboard,log,import,history,settings}.tsx` |
| Server functions | `src/server/auth.ts` (`getSession`, `requireUser` middleware), `src/server/usage.ts` |
| Estimation model | `src/lib/impact.ts`: every coefficient and source lives here |
| Chat export parsing | `src/lib/chat-export.ts`: runs in the browser, only daily counts reach the server |
| Design system | `src/styles.css`: carbon-copy palette (indigo ink on cream, canary and pink), Climate Crisis for the hero (it melts as the receipt grows), Bricolage Grotesque for text, Martian Mono for data. `src/components/receipt.tsx`, `src/components/pixel-icon.tsx` |
| Dithered illustrations | `src/lib/dither.ts` (Bayer dithering, noise), `src/components/dither-scene.tsx` (globe, data centre, wind turbines) |
| Schema | `src/db/schema.ts`, migrations in `drizzle/` |
| Cloudflare config | `cloudflare.config.ts` (domains, D1 binding `DB`, variables), `src/start.ts` (redirect to the canonical host) |
