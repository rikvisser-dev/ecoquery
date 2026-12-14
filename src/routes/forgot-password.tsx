import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/forgot-password")({
	head: () => ({ meta: [{ title: "Reset password · EcoQuery" }] }),
	component: ForgotPassword,
});

function ForgotPassword() {
	const [sentTo, setSentTo] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const email = String(new FormData(e.currentTarget).get("email"));
		setPending(true);
		setError(null);
		const { error } = await authClient.requestPasswordReset({
			email,
			redirectTo: "/reset-password",
		});
		setPending(false);
		if (error) {
			setError(error.message ?? "Something went wrong. Try again.");
			return;
		}
		setSentTo(email);
	}

	return (
		<div className="page-wrap py-16">
			<h1 className="display text-5xl sm:text-6xl">Reset your password</h1>
			{sentTo ? (
				<div className="mt-6 max-w-md space-y-4">
					<p className="m-0">
						If <strong>{sentTo}</strong> has an account, a reset link is on its
						way. It works for one hour.
					</p>
					<p className="m-0 text-ink-soft">
						Nothing after a few minutes? Check the spam folder, or the spelling
						of the address.
					</p>
					<Link to="/login" className="btn-secondary">
						Back to sign in
					</Link>
				</div>
			) : (
				<>
					<p className="mt-5 max-w-md text-ink-soft">
						Enter the email you signed up with and we'll send a link to choose a
						new password.
					</p>
					<form onSubmit={onSubmit} className="mt-9 grid max-w-md gap-5">
						<label className="field">
							Email
							<input name="email" type="email" required autoComplete="email" />
						</label>
						{error && (
							<p role="alert" className="m-0 text-xs text-destructive">
								{error}
							</p>
						)}
						<div className="mt-1 flex flex-wrap items-center gap-6">
							<button type="submit" className="btn-primary" disabled={pending}>
								{pending ? "Please wait…" : "Send reset link"}
							</button>
							<Link to="/login" className="link text-xs">
								Back to sign in
							</Link>
						</div>
					</form>
				</>
			)}
		</div>
	);
}
