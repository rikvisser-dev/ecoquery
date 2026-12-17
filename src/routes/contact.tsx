import type { UseMutateFunction } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useId, useState } from "react";

import { FormAlert } from "#/components/auth-layout";
import { Select } from "#/components/select";
import type { TurnstileStatus } from "#/components/turnstile";
import { useTurnstile } from "#/components/turnstile";
import { NO_CAPTURE } from "#/lib/analytics";
import type { ContactMessageInput } from "#/lib/contact";
import type { ContactTopic } from "#/lib/contact-form";
import {
	CONTACT_EMAIL,
	CONTACT_LIMITS,
	CONTACT_TOPIC_KEYS,
	CONTACT_TOPICS,
	CONTACT_TURNSTILE,
	contactFormProblem,
	topicParam,
} from "#/lib/contact-form";
import { focusOnMount } from "#/lib/focus-on-mount";
import { sendContactMessageMutation } from "#/lib/queries";
import { OPERATOR, seo } from "#/lib/site";

const TOPIC_OPTIONS = CONTACT_TOPIC_KEYS.map((value) => ({
	label: CONTACT_TOPICS[value].label,
	value,
}));

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

/** Why the form can't send yet, while Turnstile has no token for it. */
const turnstileProblem = (status: TurnstileStatus): string =>
	status === "failed"
		? `The spam check couldn't run. Reload the page, or email ${CONTACT_EMAIL}.`
		: "Still checking that you're not a bot. Send it again in a moment.";

interface ContactFormProps {
	/** Name and email to start from: the account's, when signed in. */
	defaults?: { email: string; name: string };
	/** Why the last send failed, from the server. */
	error?: string;
	initialTopic: ContactTopic;
	onSend: UseMutateFunction<void, Error, ContactMessageInput>;
	pending: boolean;
}

const ContactForm = ({
	defaults,
	error,
	initialTopic,
	onSend,
	pending,
}: ContactFormProps) => {
	const [topic, setTopic] = useState(initialTopic);
	const [problem, setProblem] = useState<string>();
	const messageId = useId();
	const hintId = useId();
	const turnstile = useTurnstile(CONTACT_TURNSTILE);
	const { reset: resetTurnstile, status: turnstileStatus } = turnstile;

	const onSubmit = useCallback(
		(e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const form = new FormData(e.currentTarget);
			const message: ContactMessageInput = {
				name: field(form, "name"),
				email: field(form, "email"),
				topic,
				message: field(form, "message"),
				turnstileToken: field(form, "cf-turnstile-response"),
			};
			const found =
				contactFormProblem(message) ??
				(message.turnstileToken
					? undefined
					: turnstileProblem(turnstileStatus));
			setProblem(found);
			if (!found) {
				// A token works once, so each attempt gets a fresh one
				onSend(message, { onSettled: resetTurnstile });
			}
		},
		[onSend, resetTurnstile, topic, turnstileStatus]
	);

	const alert = problem ?? error;

	return (
		<form
			className="grid max-w-[38rem] gap-6"
			method="post"
			onSubmit={onSubmit}
		>
			{/* The visitor's own name, email and message: no click data from them */}
			<div className={`grid gap-4 sm:grid-cols-2 ${NO_CAPTURE}`}>
				<label className="field">
					Name
					<input
						autoComplete="name"
						defaultValue={defaults?.name}
						maxLength={CONTACT_LIMITS.name}
						name="name"
						required
					/>
				</label>
				<label className="field">
					Email
					<input
						autoComplete="email"
						defaultValue={defaults?.email}
						maxLength={CONTACT_LIMITS.email}
						name="email"
						required
						type="email"
					/>
				</label>
			</div>
			<Select
				label="What's it about?"
				name="topic"
				onChange={setTopic}
				options={TOPIC_OPTIONS}
				value={topic}
			/>
			<div className={`field ${NO_CAPTURE}`}>
				<label htmlFor={messageId}>Message</label>
				<textarea
					aria-describedby={hintId}
					id={messageId}
					maxLength={CONTACT_LIMITS.message}
					name="message"
					required
					rows={8}
				/>
				<span className="field-hint" id={hintId}>
					{CONTACT_TOPICS[topic].hint}
				</span>
			</div>
			{alert ? <FormAlert>{alert}</FormAlert> : null}
			<div>
				{/* Cloudflare Turnstile. It takes no room until it needs a click. */}
				<div
					className={turnstile.needsClick ? "mb-6" : undefined}
					ref={turnstile.container}
				/>
				<div className="flex flex-wrap items-center gap-x-6 gap-y-3">
					<button className="btn-primary" disabled={pending} type="submit">
						{pending ? "Sending…" : "Send message"}
					</button>
					<p className="text-ink-soft m-0 text-xs">
						Cloudflare Turnstile keeps spam out.{" "}
						<Link className="link" to="/privacy">
							Privacy
						</Link>
					</p>
				</div>
			</div>
		</form>
	);
};

const MessageSent = ({
	email,
	onAnother,
}: {
	email: string;
	onAnother: () => void;
}) => (
	<section aria-labelledby="message-sent" className="max-w-[38rem]">
		<div className="kicker">Message sent</div>
		<h2
			className="display mt-4 text-4xl outline-none sm:text-5xl"
			id="message-sent"
			ref={focusOnMount}
			tabIndex={-1}
		>
			Thanks for writing
		</h2>
		<p className="mt-5 mb-0">
			The reply will go to{" "}
			<strong className={`break-all ${NO_CAPTURE}`}>{email}</strong>.
		</p>
		<p className="text-ink-soft mt-3 mb-0">
			Nothing back? Check the spam folder, or email{" "}
			<a className="link" href={`mailto:${CONTACT_EMAIL}`}>
				{CONTACT_EMAIL}
			</a>
			.
		</p>
		<button className="btn-secondary mt-8" onClick={onAnother} type="button">
			Send another message
		</button>
	</section>
);

const ContactAside = () => (
	<aside className="panel grid content-start gap-6 self-start p-6">
		<div>
			<h2 className="caption m-0">Rather use email?</h2>
			<p className="mt-3 mb-0">
				<a className="link" href={`mailto:${CONTACT_EMAIL}`}>
					{CONTACT_EMAIL}
				</a>
			</p>
		</div>
		<div>
			<h2 className="caption m-0">Your data</h2>
			<p className="text-ink-soft mt-3 mb-0">
				To see, correct or delete what is stored about you, choose &ldquo;
				{CONTACT_TOPICS.privacy.label}&rdquo; above or email{" "}
				<a className="link" href={`mailto:${OPERATOR.privacyEmail}`}>
					{OPERATOR.privacyEmail}
				</a>
				.
			</p>
		</div>
		<div>
			<h2 className="caption m-0">Who reads it</h2>
			<p className="text-ink-soft mt-3 mb-0">
				EcoQuery is created and operated by{" "}
				<a className="link" href={OPERATOR.url} rel="noopener">
					{OPERATOR.name}
				</a>
				. Messages go to its support system, not this site&rsquo;s database.{" "}
				<Link className="link" to="/privacy">
					Privacy
				</Link>
			</p>
		</div>
	</aside>
);

const Contact = () => {
	const { session } = Route.useRouteContext();
	const { topic: linkedTopic } = Route.useSearch();
	const {
		mutate: send,
		status,
		error,
		reset,
		variables,
	} = useMutation(sendContactMessageMutation);

	return (
		<div className="page-wrap py-16">
			<header className="max-w-3xl pb-14">
				<h1 className="display mt-4 text-6xl sm:text-7xl">Get in touch</h1>
				<p className="text-ink-soft mt-6 max-w-[38rem] text-[15px]">
					Ask about a figure, point out a source we&apos;ve missed, or tell us
					what isn&apos;t working. Messages go to {OPERATOR.name}, which runs
					EcoQuery, and the answer comes by email.
				</p>
			</header>

			<div className="grid gap-14 border-t-2 pt-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
				{status === "success" ? (
					<MessageSent email={variables.email.trim()} onAnother={reset} />
				) : (
					<ContactForm
						defaults={session?.user}
						error={error?.message}
						initialTopic={linkedTopic ?? "question"}
						onSend={send}
						pending={status === "pending"}
					/>
				)}
				<ContactAside />
			</div>
		</div>
	);
};

export const Route = createFileRoute("/contact")({
	// /contact?topic=data starts the form on that topic
	validateSearch: (
		search: Record<string, unknown>
	): { topic?: ContactTopic } => {
		const topic = topicParam(search.topic);
		return topic ? { topic } : {};
	},
	head: () => seo("contact"),
	component: Contact,
});
