import { bindings, defineConfig } from "cf/config";

/**
 * The one address the site is served from. Other attached domains redirect here (see src/start.ts).
 * Keep in step with SITE_URL in src/lib/site.ts: importing it here keeps it out of the worker bundle.
 */
const PRODUCTION_URL = "https://ecoquery.eu";

export default defineConfig(({ mode }) => ({
	worker: {
		name: "ecoquery",
		compatibilityDate: "2025-12-01",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "@tanstack/react-start/server-entry",
		observability: { enabled: true },
		// Most requests read or write D1, which lives in one region. Smart Placement
		// runs the Worker near the database when that beats running near the visitor.
		placement: { mode: "smart" },
		// Enabled in the dashboard. Set here too, or `cf deploy` would turn it off and refuse to
		// deploy because the local config no longer matches the dashboard.
		previewUrls: true,
		// Every hostname that reaches the app. All but the first redirect to it.
		domains: [
			"ecoquery.eu",
			"www.ecoquery.eu",
			"ecoquery.nl",
			"www.ecoquery.nl",
		],
		env: {
			// Read replication is on for this database (see src/db/replication.ts):
			//   cf d1 edit <id> --read-replication-mode auto
			// The EU jurisdiction keeps the replicas inside the EU.
			DB: bindings.d1({
				name: "ecoquery",
				id: "fb1f5c4e-13fc-4d50-91fe-6c7fed38679f",
			}),
			// Usage-data shards (src/db/shard-routing.ts). Shard 0 is DB above.
			// Migrations for these are in drizzle-shard/.
			USAGE_SHARD_1: bindings.d1({
				name: "ecoquery-usage-1",
				id: "8b9fd20e-c375-4943-aa9d-aadc281da0b2",
			}),
			USAGE_SHARD_2: bindings.d1({
				name: "ecoquery-usage-2",
				id: "dc8cdf0a-d2ed-4a32-a5cd-e1408356dbfe",
			}),
			USAGE_SHARD_3: bindings.d1({
				name: "ecoquery-usage-3",
				id: "dfae8242-85a8-420c-98cc-488cadaada05",
			}),
			// Better Auth checks request origins against this.
			BETTER_AUTH_URL: bindings.text(
				mode === "development" ? "http://localhost:3000" : PRODUCTION_URL
			),
			// Sends password-reset email and contact form messages through
			// Cloudflare Email Service.
			EMAIL: bindings.sendEmail({
				allowedSenderAddresses: ["no-reply@ecoquery.eu"],
			}),
			// Rate-limit namespace IDs are shared by every Worker in the Cloudflare account:
			// two Workers using the same ID share one counter. EcoQuery uses 42xx. Before
			// adding one, check that no other Worker uses the ID (the ratelimit bindings in
			// GET /accounts/{id}/workers/scripts/{name}/settings).
			// Per-IP cap on every request that reaches the Worker (src/server/rate-limit.ts).
			// Counted per Cloudflare location, so it stops floods, not careful abuse.
			REQUEST_LIMITER: bindings.rateLimit({
				namespace: "4201",
				simple: { limit: 300, period: 60 },
			}),
			// Per-user cap on dashboard writes: logging, imports, deletes, settings.
			WRITE_LIMITER: bindings.rateLimit({
				namespace: "4202",
				simple: { limit: 30, period: 60 },
			}),
			// Per-IP cap on contact form messages, each of which sends an email.
			CONTACT_LIMITER: bindings.rateLimit({
				namespace: "4203",
				simple: { limit: 3, period: 60 },
			}),
			// Set with `cf workers secrets`; locally they come from .dev.vars.
			BETTER_AUTH_SECRET: bindings.secret(),
			// Sign in with GitHub, from a GitHub OAuth app (README.md). Production
			// and local development each have their own app.
			GITHUB_CLIENT_ID: bindings.secret(),
			GITHUB_CLIENT_SECRET: bindings.secret(),
			// Checks the contact form's Turnstile tokens (src/lib/contact-form.ts
			// has the widget's public sitekey). One widget serves production and
			// localhost; the server only accepts tokens made on its own hostname.
			TURNSTILE_SECRET: bindings.secret(),
			// Hands contact form messages to Supsys (src/lib/supsys.ts): the same
			// value as Supsys's FORMS_API_TOKEN. Empty locally, where messages
			// are emailed instead.
			SUPSYS_FORMS_TOKEN: bindings.secret(),
		},
	},
}));
