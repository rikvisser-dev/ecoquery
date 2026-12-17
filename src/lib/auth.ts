import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { env, waitUntil } from "cloudflare:workers";

import { db } from "#/db";
import * as schema from "#/db/schema";
import { shardForNewUser } from "#/db/shard-routing";
import { deleteUsageData } from "#/db/shards";
import {
	NO_PROVIDER_TOKENS,
	refuseUnverifiedEmail,
} from "#/lib/oauth-accounts";
import { OPERATOR } from "#/lib/site";

const FROM = { name: "EcoQuery", email: "no-reply@ecoquery.eu" };

const SESSION_COOKIE_CACHE_SECONDS = 5 * 60;

const resetEmail = (name: string, url: string) => {
	const text = [
		`Hi ${name},`,
		"",
		"Someone asked to reset the password for your EcoQuery account. If that was you, open this link within the next hour to choose a new one:",
		"",
		url,
		"",
		"If it wasn't you, ignore this email. Your password stays as it is.",
		"",
		`EcoQuery is created and operated by ${OPERATOR.name}, ${OPERATOR.url}`,
	].join("\n");
	const html = `<p>Hi ${escapeHtml(name)},</p>
<p>Someone asked to reset the password for your EcoQuery account. If that was you, open this link within the next hour to choose a new one:</p>
<p><a href="${escapeHtml(url)}">Reset my password</a></p>
<p>If it wasn't you, ignore this email. Your password stays as it is.</p>
<p style="color:#45695c;font-size:13px">EcoQuery is created and operated by <a href="${OPERATOR.url}">${OPERATOR.name}</a>.</p>`;
	return { text, html };
};

const escapeHtml = (value: string) =>
	value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");

/** Sends a password reset link. A failure is logged, never shown. */
const sendResetEmail = async (to: string, name: string, url: string) => {
	try {
		await env.EMAIL.send({
			from: FROM,
			to,
			subject: "Reset your EcoQuery password",
			...resetEmail(name, url),
		});
	} catch (error) {
		console.error("Password reset email failed to send", error);
	}
};

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	secret: env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, {
		provider: "sqlite",
		schema: {
			user: schema.user,
			session: schema.session,
			account: schema.account,
			verification: schema.verification,
			rateLimit: schema.rateLimit,
		},
	}),
	session: {
		// Every page load checks the session (src/routes/__root.tsx) and so does
		// every signed-in server function. A signed cookie answers those for five
		// minutes instead of two D1 reads each time. The cost: a session revoked on
		// another device keeps working there for up to five minutes.
		cookieCache: { enabled: true, maxAge: SESSION_COOKIE_CACHE_SECONDS },
	},
	user: {
		validateUserInfo: refuseUnverifiedEmail,
		additionalFields: {
			// Set on sign-up below; users can't choose it.
			shard: { type: "number", required: false, input: false },
			// Settings → Privacy: keeps this person's analytics anonymous
			// (src/lib/analytics.ts). Changed with updateUser.
			analyticsAnonymous: {
				type: "boolean",
				required: false,
				defaultValue: false,
				input: true,
			},
		},
		// Lets signed-in users delete their own account from Settings
		deleteUser: {
			enabled: true,
			// Shard databases have no user table to cascade from, so the usage
			// data goes first. If this fails, the account isn't deleted either.
			beforeDelete: (user) => deleteUsageData(user.id),
		},
	},
	databaseHooks: {
		user: {
			create: {
				// Spread new users across the usage shards.
				before: (user) =>
					Promise.resolve({ data: { ...user, shard: shardForNewUser() } }),
			},
		},
		account: {
			create: { before: () => Promise.resolve({ data: NO_PROVIDER_TOKENS }) },
			update: { before: () => Promise.resolve({ data: NO_PROVIDER_TOKENS }) },
		},
	},
	socialProviders: {
		// The callback URL is BETTER_AUTH_URL + /api/auth/callback/github, so
		// local development needs a GitHub OAuth app of its own (README.md).
		github: {
			clientId: env.GITHUB_CLIENT_ID,
			clientSecret: env.GITHUB_CLIENT_SECRET,
			// Nothing shows the avatar, so its address isn't kept.
			mapProfileToUser: () => ({ image: undefined }),
		},
	},
	account: {
		// Signing in again would only rewrite the tokens the hooks above drop.
		updateAccountOnSignIn: false,
		// Signing in with GitHub never joins an account that already has its
		// email address: sign-ups here don't verify email, so whoever made that
		// account may not own the address. Signed-in users connect GitHub from
		// Settings instead, and GitHub's verified email must match the account's.
		accountLinking: { disableImplicitLinking: true },
	},
	// Where a GitHub sign-in that can't continue (an expired or tampered
	// state, say) ends up, with ?error=. Each button names its own page too.
	onAPIError: { errorURL: "/login" },
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 8,
		resetPasswordTokenExpiresIn: 60 * 60,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: ({ user, url }) => {
			// Sent in the background so the response takes the same time whether
			// or not the address has an account.
			waitUntil(sendResetEmail(user.email, user.name, url));
			return Promise.resolve();
		},
	},
	// Counted in D1 so limits hold across every Worker instance. The rules
	// cover anything that checks a password or sends email; keys are per IP.
	rateLimit: {
		enabled: true,
		storage: "database",
		window: 60,
		max: 100,
		customRules: {
			"/sign-in/email": { window: 60, max: 10 },
			"/sign-up/email": { window: 60, max: 5 },
			"/request-password-reset": { window: 300, max: 3 },
			"/reset-password": { window: 60, max: 10 },
			"/change-password": { window: 60, max: 10 },
			"/delete-user": { window: 60, max: 10 },
		},
	},
	advanced: {
		// Behind Cloudflare the visitor's address is in this header.
		ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
	},
	// tanstackStartCookies must be the last plugin
	plugins: [tanstackStartCookies()],
});
