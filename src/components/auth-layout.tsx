import { Link } from "@tanstack/react-router";
import { useCallback, useId, useState } from "react";

import { HillsScene } from "#/components/dither-scene";
import type { PixelIconName } from "#/components/pixel-icon";
import { PixelIcon } from "#/components/pixel-icon";

/** What an account gives you, beside every sign-in page. */
const POINTS: { icon: PixelIconName; text: string }[] = [
	{
		icon: "bolt",
		text: "Log by hand, import a ChatGPT or Claude export, or let your agents log their own use.",
	},
	{
		icon: "cloud",
		text: "See each month's energy, carbon and water against a budget you set, with tips that fit how you work.",
	},
	{
		icon: "check",
		text: "Delete your data, or the whole account, from Settings whenever you like.",
	},
];

/** The coloured half of the page: the same sunrise as "Count your own" on the homepage. */
const AuthAside = () => (
	<aside aria-labelledby="auth-aside-title" className="auth-aside">
		<div className="auth-aside-copy">
			<div className="kicker">With an account</div>
			<h2
				className="display mt-4 text-[clamp(40px,4.4vw,60px)]"
				id="auth-aside-title"
			>
				Count your own
			</h2>
			<p className="mt-5 mb-0 max-w-[30rem] text-lg">
				What does your own AI use cost the planet? An account keeps the tally,
				month by month.
			</p>
			<ul className="m-0 mt-8 grid max-w-[30rem] list-none gap-4 p-0">
				{POINTS.map((p) => (
					<li className="grid grid-cols-[20px_1fr] gap-x-4" key={p.icon}>
						<PixelIcon className="mt-0.5" name={p.icon} size={20} />
						<span>{p.text}</span>
					</li>
				))}
			</ul>
		</div>
		<HillsScene />
	</aside>
);

/**
 * The frame for signing in, signing up and resetting a password: the form on
 * the left, what an account is for on the right. On narrow screens the form
 * comes first and the panel follows it.
 */
export const AuthLayout = ({
	kicker,
	title,
	intro,
	children,
	footer,
}: {
	kicker: string;
	title: string;
	intro?: React.ReactNode;
	children: React.ReactNode;
	/** Links to the other auth pages, under a dashed rule. */
	footer?: React.ReactNode;
}) => (
	<div className="auth-shell">
		<div className="auth-main">
			<div className="w-full max-w-[28rem]">
				<div className="kicker">{kicker}</div>
				<h1 className="display mt-4 text-5xl sm:text-6xl">{title}</h1>
				{intro ? <div className="text-ink-soft mt-5">{intro}</div> : null}
				<div className="mt-9">{children}</div>
				{footer ? <div className="auth-foot">{footer}</div> : null}
			</div>
		</div>
		<AuthAside />
	</div>
);

/** A password input with a button that shows what was typed. */
export const PasswordField = ({
	label = "Password",
	autoComplete,
	hint,
	action,
}: {
	label?: string;
	autoComplete: "current-password" | "new-password";
	hint?: string;
	/**
	 * A link shown on the label's line, such as "Forgot password?". It comes
	 * after the input in the page, so the Tab key goes from email straight to
	 * the password.
	 */
	action?: React.ReactNode;
}) => {
	const id = useId();
	const hintId = `${id}-hint`;
	const [shown, setShown] = useState(false);
	const toggle = useCallback(() => setShown((s) => !s), []);

	return (
		<div className="field password-field">
			<label htmlFor={id}>{label}</label>
			<span className="password">
				<input
					aria-describedby={hint ? hintId : undefined}
					autoComplete={autoComplete}
					id={id}
					minLength={8}
					name="password"
					required
					type={shown ? "text" : "password"}
				/>
				<button
					aria-controls={id}
					aria-label={shown ? "Hide password" : "Show password"}
					className="password-toggle"
					onClick={toggle}
					type="button"
				>
					{shown ? "Hide" : "Show"}
				</button>
			</span>
			{action ? <span className="password-action">{action}</span> : null}
			{hint ? (
				<span className="field-hint" id={hintId}>
					{hint}
				</span>
			) : null}
		</div>
	);
};

/** Why a form didn't go through. */
export const FormAlert = ({ children }: { children: React.ReactNode }) => (
	<p className="form-alert" role="alert">
		{children}
	</p>
);

/** The link on the password label's line, back to the reset flow. */
export const ForgotPasswordLink = () => (
	<Link className="link tracking-normal normal-case" to="/forgot-password">
		Forgot password?
	</Link>
);
