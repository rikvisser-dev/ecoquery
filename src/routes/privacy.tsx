import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
	head: () => ({ meta: [{ title: "Privacy · EcoQuery" }] }),
	component: Privacy,
});

const STORED = [
	["Your account", "Name, email address and a hashed password."],
	[
		"Sign-in sessions",
		"A session cookie, plus the IP address and browser of each sign-in, so sessions can be told apart and revoked.",
	],
	[
		"Sign-in attempts",
		"A short-lived counter per IP address, used to block password guessing.",
	],
	[
		"Usage you log",
		"The date, tool, model if you pick one, kind of use, count and any note you type.",
	],
	[
		"Chat imports",
		"The file name, the number of conversations and responses, the date range, and monthly totals per model, where the export names the model.",
	],
	["Settings", "Your carbon assumption and monthly budget."],
	[
		"Anonymous analytics",
		"Which pages are visited, clicks, the browser, an approximate location from the IP address, and errors the site runs into. Sent through this site to PostHog in the EU without cookies, and never linked to your account or the usage you log.",
	],
	[
		"Password resets",
		"If you ask for one, a single-use link is emailed to you through Cloudflare and expires after an hour.",
	],
];

const NOT_STORED = [
	"The text of your chats. Export files are read in your browser and only counts are sent.",
	"Advertising trackers or cookies for analytics. This site loads no third-party scripts or fonts.",
	"Payment details. There is nothing to pay for.",
	"Anything from the share buttons. They are plain links: no social network hears about your visit unless you click one.",
];

function Privacy() {
	return (
		<div className="page-wrap py-16">
			<header className="max-w-3xl pb-14">
				<h1 className="display mt-4 text-6xl sm:text-7xl">
					What this site stores
				</h1>
				<p className="text-ink-soft mt-6 max-w-[38rem] text-[15px]">
					The public pages need no account and set no cookies. They only send
					anonymous visit and error statistics. If you sign up to track your own
					usage, this is everything that is kept.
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
						you can download everything stored about your usage as JSON or CSV,
						clear all usage data, or delete your account. Deleting the account
						removes all of the above straight away.
					</p>
				</div>
			</section>
		</div>
	);
}
