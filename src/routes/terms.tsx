import { createFileRoute, Link } from "@tanstack/react-router";

import { absoluteUrl, DATASET_LICENSE, OPERATOR, PAGES, seo } from "#/lib/site";

/** Change this whenever the terms below change. */
const LAST_UPDATED = "19 December 2026";

const DATASET_URL = absoluteUrl(PAGES.data.path);
const REPO_URL = "https://github.com/rivi-software/ecoquery";
const SITE_LICENSE_URL = "https://www.gnu.org/licenses/agpl-3.0.html";
const CLI_LICENSE_URL = "https://opensource.org/license/mit";

const FAIR_USE = [
	"Don't try to get into accounts or data that aren't yours, or get around the site's request limits or security.",
	"Don't send more requests than the limits allow. Scripts and agents may read the public pages, download the dataset and use the API, as long as they stay within them.",
	"Don't use EcoQuery to break the law, to harm others, or to send email to people who didn't ask for it, for example with password resets.",
	`If you find a security problem, email ${OPERATOR.supportEmail} instead of testing it on someone else's account.`,
];

const NOT_A_LETTER = /[^a-z]+/u;

/** "Estimates, not measurements" → "estimates-not-measurements" */
const slug = (title: string): string =>
	title.toLowerCase().split(NOT_A_LETTER).filter(Boolean).join("-");

/** A titled part of the terms. Its id is the title's slug ("The dataset" → #the-dataset), so other pages can link to it. */
const Section = ({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) => (
	<section
		className="grid gap-x-10 gap-y-4 border-t-2 py-10 lg:grid-cols-[18rem_1fr]"
		id={slug(title)}
	>
		<h2 className="display m-0 text-3xl">{title}</h2>
		<div className="grid max-w-[38rem] gap-3">{children}</div>
	</section>
);

const Mail = ({ to }: { to: string }) => (
	<a className="link" href={`mailto:${to}`}>
		{to}
	</a>
);

const Terms = () => (
	<div className="page-wrap py-16">
		<header className="max-w-3xl pb-14">
			<h1 className="display mt-4 text-6xl sm:text-7xl">Terms of service</h1>
			<p className="mt-6 max-w-[38rem] text-[15px]">
				These terms apply when you use EcoQuery: this website, its dataset, the
				API, the MCP server and the ecoquery CLI. EcoQuery is created and
				operated by{" "}
				<a className="link" href={OPERATOR.url} rel="noopener">
					{OPERATOR.name}
				</a>{" "}
				({OPERATOR.legalName}, established in the Netherlands).
			</p>
			<p className="text-ink-soft mt-3 max-w-[38rem] text-[15px]">
				Reading the public pages needs no account. By making an account, or by
				using EcoQuery with one of its API tokens, you accept these terms. What
				is stored about you is described on the{" "}
				<Link className="link text-ink" to="/privacy">
					privacy page
				</Link>
				.
			</p>
			<p className="data mt-5">Last updated {LAST_UPDATED}</p>
		</header>

		<Section title="Estimates, not measurements">
			<p className="m-0">
				EcoQuery estimates what AI use costs in energy, carbon and water. The
				estimates are built from published figures that often disagree, and from
				assumptions explained under{" "}
				<Link className="link" to="/methodology">
					Assumptions and sources
				</Link>
				. The real cost of your use may be much higher or lower.
			</p>
			<p className="text-ink-soft m-0">
				Use them to get a sense of scale and to compare choices. They are not
				audited, and they are not meant as the only basis for sustainability
				reports, environmental claims or other decisions with legal or financial
				consequences. Nothing on the site is professional advice.
			</p>
		</Section>

		<Section title="Your account">
			<p className="m-0">
				You need to be 16 or older to make an account. Use an email address that
				is yours, so you can reset your password.
			</p>
			<p className="m-0">
				Keep your password and API tokens to yourself. Whatever is logged with
				your account or one of its tokens, including by agents you connect,
				counts as yours. If a token may have leaked, revoke it in{" "}
				<Link className="link" to="/settings">
					Settings
				</Link>
				.
			</p>
			<p className="text-ink-soft m-0">
				You can delete your account in Settings whenever you like.{" "}
				{OPERATOR.name} may suspend or close an account that breaks these terms
				or puts EcoQuery or others at risk. You are then told why and how to
				object, unless the law or safety doesn&apos;t allow that, and where
				possible you can export your usage first.
			</p>
		</Section>

		<Section title="What you log">
			<p className="m-0">
				The usage, notes and imports you log stay yours. You allow{" "}
				{OPERATOR.name} to store and process them to run EcoQuery for you, and
				to include them in combined, anonymous figures as described under
				Research and insights on the{" "}
				<Link className="link" to="/privacy">
					privacy page
				</Link>
				. Deleting your account ends both.
			</p>
			<p className="text-ink-soft m-0">
				Notes are for your own records and nobody else sees them. Don&apos;t put
				anything in one that you aren&apos;t allowed to share, such as other
				people&apos;s personal details, passwords or anything illegal.
			</p>
		</Section>

		<Section title="Fair use">
			<ul className="m-0 grid list-none gap-3 p-0">
				{FAIR_USE.map((line) => (
					<li className="flex gap-3" key={line}>
						<span aria-hidden className="bg-ink mt-2 size-2 shrink-0" />
						{line}
					</li>
				))}
			</ul>
		</Section>

		<Section title="The dataset">
			<p className="m-0">
				The figures on the{" "}
				<Link className="link" to="/data">
					dataset page
				</Link>
				, including the JSON and CSV downloads, are published under the{" "}
				<a className="link" href={DATASET_LICENSE.url} rel="noopener">
					Creative Commons Attribution 4.0 licence ({DATASET_LICENSE.name})
				</a>
				. You may copy, share and adapt them, also commercially, as long as you
				credit &ldquo;EcoQuery by {OPERATOR.name}&rdquo; with a link to{" "}
				<a className="link" href={DATASET_URL}>
					{DATASET_URL}
				</a>
				, and say if you changed anything.
			</p>
			<p className="text-ink-soft m-0">
				The licence covers the compilation and the text {OPERATOR.name} wrote
				for it, such as what each figure counts and its limits. The sentences
				quoted from sources, and the documents they come from, belong to their
				authors. The figures are compiled with care, but some may be wrong or
				out of date.
			</p>
		</Section>

		<Section title="Code and name">
			<p className="m-0">
				The code of this site and of the ecoquery CLI is{" "}
				<a className="link" href={REPO_URL} rel="noopener">
					published on GitHub
				</a>
				. The site is under the{" "}
				<a className="link" href={SITE_LICENSE_URL} rel="noopener">
					GNU Affero General Public License 3.0
				</a>
				: you may use, change and share it for anything, and if you run a
				changed copy as a website, you must offer its source code to the people
				who use it. The CLI is under the{" "}
				<a className="link" href={CLI_LICENSE_URL} rel="noopener">
					MIT License
				</a>
				, so you may use it in anything, open or closed. The licence texts are
				what counts.
			</p>
			<p className="text-ink-soft m-0">
				The EcoQuery name belongs to {OPERATOR.name}. Don&apos;t use it in a way
				that suggests {OPERATOR.name} made or supports something it didn&apos;t.
				Sources linked from the site, GitHub sign-in and the share buttons are
				run by others, under their own terms.
			</p>
		</Section>

		<Section title="Changes">
			<p className="m-0">
				EcoQuery is free. {OPERATOR.name} may change it, add or remove features,
				or stop running it. It is provided as it is, without a promise that it
				will always be available or free of errors.
			</p>
			<p className="text-ink-soft m-0">
				If a change to these terms or to EcoQuery is to your disadvantage,
				account holders are told by email or with a notice on the site at least
				30 days before it applies, unless the law or security calls for a faster
				change. If you don&apos;t agree, you can export your usage with the
				ecoquery CLI or the MCP server and delete your account before then. If
				EcoQuery closes down, account holders get the same notice.
			</p>
		</Section>

		<Section title="Liability and law">
			<p className="m-0">
				As far as the law allows, {OPERATOR.name} is not liable for damage from
				using EcoQuery or from relying on its estimates. This does not limit
				liability for damage caused on purpose or through gross negligence, or
				any other liability the law doesn&apos;t allow to be limited.
			</p>
			<p className="m-0">
				Dutch law applies to these terms. If you use EcoQuery as a consumer, you
				keep the protection the law of the country where you live gives you, and
				you can take a dispute to a court there. Nothing in these terms takes
				away your rights as a consumer.
			</p>
			<p className="text-ink-soft m-0">
				If part of these terms turns out to be invalid, the rest still applies.
			</p>
		</Section>

		<Section title="Questions and reports">
			<p className="m-0">
				Questions about these terms or EcoQuery go to{" "}
				<Mail to={OPERATOR.supportEmail} />, and questions about your data to{" "}
				<Mail to={OPERATOR.privacyEmail} />. Both are answered in English and
				Dutch, and {OPERATOR.supportEmail} is also the point of contact for
				authorities.
			</p>
			<p className="text-ink-soft m-0">
				To report something illegal stored in EcoQuery, email{" "}
				<Mail to={OPERATOR.abuseEmail} /> with where it is, why you think it is
				illegal, and your name and email address. {OPERATOR.name} doesn&apos;t
				read what people log, and acts on reports. A person reviews each one,
				you hear what was decided, and the account holder is told of any action
				and why.
			</p>
		</Section>
	</div>
);

export const Route = createFileRoute("/terms")({
	head: () => seo("terms"),
	component: Terms,
});
