import { createFileRoute, Link } from "@tanstack/react-router";

import { RecordingsSwitch } from "#/components/recordings-banner";
import { OPERATOR, seo } from "#/lib/site";

const STORED = [
	[
		"Your account",
		"Name, email address, and a hashed password if you have one.",
	],
	[
		"GitHub sign-in",
		"If you sign in with GitHub, your GitHub account's ID number, so it is recognised next time. An account opened with GitHub takes its name and verified email address from there. No avatar and no GitHub token are kept: the site asks GitHub who you are while you sign in, and never again.",
	],
	[
		"Sign-in sessions",
		"A session cookie, plus the IP address and browser of each sign-in, so sessions can be told apart and revoked.",
	],
	[
		"Sign-in attempts",
		"A short-lived counter per IP address, used to block password guessing.",
	],
	[
		"Request limits",
		"Short-lived counters per IP address, and per account for changes you make, that stop floods of requests. They reset within a minute and are never written to the database.",
	],
	[
		"Usage you log",
		"The date, tool, model if you pick one, kind of use, count and any note you type.",
	],
	[
		"Chat imports",
		"The file name, the number of conversations and responses, the date range, and monthly totals per model, where the export names the model.",
	],
	[
		"Usage agents log",
		"If you make an API token, the same fields for each use an agent or the ecoquery CLI reports: date, tool, model, kind, count and an optional note. Without a note, a day's uses of one tool and model are kept as a single running total. The Claude Code hook sends only the model name, never the conversation. A token can also import and export your usage, but it can't see or change your account.",
	],
	[
		"API tokens",
		"The name you give each token, its first ten characters, a SHA-256 hash of the rest, when it was made and roughly when it was last used. The token itself is shown once and not kept.",
	],
	[
		"Settings",
		"Your carbon assumption and monthly budget, and what you mainly use AI for if you choose to say. That choice only changes how your insights are worded.",
	],
	[
		"Analytics",
		"Which pages are visited and how quickly they load, clicks, where on a page people click and scroll, the browser, an approximate location from the IP address, whether the visitor was signed in, and errors the site runs into. Also what was done, such as logging usage (with its kind, count, tool and model if picked from the site's lists, and whether it came from the form, an import or an agent), importing chat history (with the number of conversations), going through the setup steps, making a token or sending a contact message, but never a note, a token or anything else you type. From agents using the EcoQuery MCP server: the agent app's name and version, which tools it calls, how long each call takes and whether it fails, but never what it sends or gets back. Sent through this site to PostHog in the EU.",
	],
	[
		"Analytics tied to your account",
		"While you're signed in, analytics is tied to your account: PostHog gets your account ID, name, email address and the date you signed up, so we can see how people use EcoQuery over time and help when something goes wrong. The same goes for what your agents and the ecoquery CLI do with your API tokens. We do this because we have a legitimate interest in improving EcoQuery, and you can object at any time: tick \"Keep my analytics anonymous\" in Settings → Privacy, and from then on your visits are counted without knowing they're yours. Visitors who aren't signed in are never identified.",
	],
	[
		"Session recordings",
		"Only if you allow them, when the site asks: a recording of how you move through the site, so we can see where people get stuck. Everything typed into a form is hidden, and once you're signed in, so is all text on the page. Allowing them stores a PostHog cookie and an ID in your browser's local storage, kept for a year. Saying no, or not answering, keeps the site cookieless; saying no stores only that answer, in local storage. You can change your answer at the bottom of this page or in Settings.",
	],
	[
		"Password resets",
		"If you ask for one, a single-use link is emailed to you through Cloudflare and expires after an hour.",
	],
	[
		"Contact messages",
		`If you use the contact form, your name, email address, the topic you pick and your message go to Supsys, ${OPERATOR.name}'s own support system, so someone can reply. Privacy requests are emailed there through Cloudflare. Your IP address is passed on to check it against a block list of spammers; Supsys keeps only a code derived from it, so a spammer can be blocked. Supsys keeps the conversation until 5 years after its last message, and uses AI to filter spam and to sort and summarise messages for the team. Nothing is kept in this site's database.`,
	],
	[
		"Spam check on the contact form",
		"The contact page loads Cloudflare Turnstile, which reads signals from your browser, such as your IP address and browser details, to tell people from bots. Most people never see it. When you send a message, this site asks Cloudflare whether the check passed, passing on your IP address. Cloudflare may set a strictly necessary cookie for the check. Nothing from it is kept on this site.",
	],
];

const PROCESSORS = [
	[
		"Cloudflare",
		"Hosts the site, its database and RIVI Software's support system, sends password-reset email and contact form messages, runs the spam check on the contact form and the AI spam filter on messages, and counts requests for the limits above. Like any web server it sees your IP address and browser with each request, and it keeps request logs for 7 days to find faults. Cloudflare runs a worldwide network, so a request may be handled outside the EU.",
		"https://www.cloudflare.com/privacypolicy/",
	],
	[
		"Anthropic",
		"Its Claude models help sort and summarise contact form messages in Supsys, RIVI Software's support system. They see the message, and the name and email address that come with it.",
		"https://www.anthropic.com/legal/privacy",
	],
	[
		"PostHog (EU)",
		"Receives the analytics, session recordings and error reports, stored in PostHog's EU region. Events are sent to this site first and forwarded from here, so your browser never connects to PostHog.",
		"https://posthog.com/privacy",
	],
];

const NOT_STORED = [
	"The text of your chats. The ecoquery CLI reads export files on your own computer and sends only counts.",
	"Advertising trackers. Analytics sets a cookie only if you allow session recordings. Apart from Cloudflare's spam check on the contact page, this site loads no third-party scripts or fonts.",
	"Payment details. There is nothing to pay for.",
	"Anything from the share buttons. They are plain links: no social network hears about your visit unless you click one.",
];

const Privacy = () => (
	<div className="page-wrap py-16">
		<header className="max-w-3xl pb-14">
			<h1 className="display mt-4 text-6xl sm:text-7xl">
				What this site stores
			</h1>
			<p className="mt-6 max-w-[38rem] text-[15px]">
				EcoQuery is created and operated by{" "}
				<a className="link" href={OPERATOR.url} rel="noopener">
					{OPERATOR.name}
				</a>
				, which is responsible for everything described on this page.
			</p>
			<p className="text-ink-soft mt-3 max-w-[38rem] text-[15px]">
				The public pages need no account, and the site sets no cookies on them
				unless you allow session recordings. They send visit and error
				statistics, and the contact form runs a spam check by Cloudflare. If you
				sign up to track your own usage, this is everything that is kept.
			</p>
		</header>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Stored</h2>
			<dl className="m-0 max-w-[38rem]">
				{STORED.map(([term, detail]) => (
					<div className="border-b py-3 first:pt-0" key={term}>
						<dt className="font-bold">{term}</dt>
						<dd className="text-ink-soft m-0">{detail}</dd>
					</div>
				))}
			</dl>
		</section>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Research and insights</h2>
			<div className="max-w-[38rem] space-y-3">
				<p className="m-0">
					{OPERATOR.name} combines the usage people log and import, and the
					analytics, into totals and averages across many accounts. For example:
					how often people use AI tools each month, or how that changes over
					time. These figures are used for research and insights and may be
					published.
				</p>
				<p className="m-0">
					Only combined figures ever leave the database. They never include your
					name, email address, notes, or anything else that could identify you,
					and groups too small to hide a single person are left out.
				</p>
				<p className="text-ink-soft m-0">
					You can opt out at any time by emailing{" "}
					<a className="link" href={`mailto:${OPERATOR.privacyEmail}`}>
						{OPERATOR.privacyEmail}
					</a>
					. Deleting your account also removes your data from future figures.
					Figures that were already published stay as they are, since they
					contain nothing about you personally.
				</p>
			</div>
		</section>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Services used</h2>
			<div className="max-w-[38rem]">
				<p className="text-ink-soft m-0 mb-4">
					Two companies process data on {OPERATOR.name}&apos;s behalf. Neither
					may use it for its own purposes. Your data is never sold, and nothing
					that identifies you is shared with anyone else.
				</p>
				<dl className="m-0">
					{PROCESSORS.map(([name, detail, policy]) => (
						<div className="border-b py-3 first:pt-0" key={name}>
							<dt className="font-bold">{name}</dt>
							<dd className="text-ink-soft m-0">
								{detail}{" "}
								<a className="link" href={policy} rel="noopener">
									Their privacy policy
								</a>
								.
							</dd>
						</div>
					))}
				</dl>
				<p className="text-ink-soft m-0 mt-4">
					If you sign in with GitHub, you approve it on GitHub, so GitHub learns
					that you use EcoQuery. GitHub handles that under its own{" "}
					<a
						className="link"
						href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"
						rel="noopener"
					>
						privacy statement
					</a>
					, not on {OPERATOR.name}&apos;s behalf.
				</p>
				<p className="text-ink-soft m-0 mt-4">
					Cloudflare describes what its spam check reads, and what it uses it
					for, in the{" "}
					<a
						className="link"
						href="https://www.cloudflare.com/turnstile-privacy-policy/"
						rel="noopener"
					>
						Turnstile privacy notice
					</a>
					: only to detect bots and improve Turnstile, not to identify or
					profile anyone.
				</p>
			</div>
		</section>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Not stored</h2>
			<ul className="m-0 max-w-[38rem] list-none space-y-3 p-0">
				{NOT_STORED.map((line) => (
					<li className="flex gap-3" key={line}>
						<span aria-hidden className="bg-ink mt-2 size-2 shrink-0" />
						{line}
					</li>
				))}
			</ul>
		</section>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Your controls</h2>
			<div className="max-w-[38rem] space-y-3">
				<p className="m-0">
					In{" "}
					<Link className="link" to="/settings">
						Settings
					</Link>{" "}
					you can keep your analytics anonymous, allow or stop session
					recordings, clear all usage data, revoke API tokens, disconnect
					GitHub, or delete your account. Deleting the account removes
					everything above from this site straight away. To have your analytics
					and recordings removed from PostHog too, email{" "}
					<a className="link" href={`mailto:${OPERATOR.privacyEmail}`}>
						{OPERATOR.privacyEmail}
					</a>
					. With an API token, the ecoquery CLI (<code>ecoquery export</code>)
					or the EcoQuery MCP server exports everything stored about your usage
					as JSON or CSV.
				</p>
				<RecordingsSwitch />
			</div>
		</section>

		<section className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]">
			<h2 className="display m-0 text-3xl">Who runs EcoQuery</h2>
			<div className="max-w-[38rem] space-y-3">
				<p className="m-0">
					EcoQuery is created, owned and operated by{" "}
					<a className="link" href={OPERATOR.url} rel="noopener">
						{OPERATOR.name}
					</a>
					, which decides what is stored and is responsible for the data
					described on this page. For questions about your data, or to use your
					rights to see, correct or delete it, email{" "}
					<a className="link" href={`mailto:${OPERATOR.privacyEmail}`}>
						{OPERATOR.privacyEmail}
					</a>
					. For anything else, use the{" "}
					<Link className="link" to="/contact">
						contact form
					</Link>
					.
				</p>
			</div>
		</section>
	</div>
);

export const Route = createFileRoute("/privacy")({
	head: () => seo("privacy"),
	component: Privacy,
});
