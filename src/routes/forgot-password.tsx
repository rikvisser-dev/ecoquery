import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/forgot-password")({
	head: () => ({ meta: [{ title: "Reset password · EcoQuery" }] }),
	component: ForgotPassword,
});

function ForgotPassword() {
	const [sentTo, setSentTo] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	const onSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const email = String(new FormData(e.currentTarget).get("email"));
		setPending(true);
		setError(null);
		const { error: requestError } = await authClient.requestPasswordReset({
			email,
			redirectTo: "/reset-password",
		});
		setPending(false);
		if (requestError) {
			setError(requestError.message ?? "Something went wrong. Try again.");
			return;
		}
		setSentTo(email);
	}, []);

	return (
		<div className="page-wrap py-16">
			<h1 className="display text-5xl sm:text-6xl">Reset your password</h1>
			{sentTo ? (
				<div className="mt-6 max-w-md space-y-4">
					<p className="m-0">
						If <strong>{sentTo}</strong> has an account, a reset link is on its
						way. It works for one hour.
					</p>
					<p className="text-ink-soft m-0">
						Nothing after a few minutes? Check the spam folder, or the spelling
						of the address.
					</p>
					<Link className="btn-secondary" to="/login">
						Back to sign in
					</Link>
				</div>
			) : (
				<>
					<p className="text-ink-soft mt-5 max-w-md">
						Enter the email you signed up with and we'll send a link to choose a
						new password.
					</p>
					<form
						className="mt-9 grid max-w-md gap-5"
						method="post"
						onSubmit={onSubmit}
					>
						<label className="field">
							Email
							<input autoComplete="email" name="email" required type="email" />
						</label>
						{Boolean(error) && (
							<p className="text-destructive m-0 text-xs" role="alert">
								{error}
							</p>
						)}
						<div className="mt-1 flex flex-wrap items-center gap-6">
							<button className="btn-primary" disabled={pending} type="submit">
								{pending ? "Please wait…" : "Send reset link"}
							</button>
							<Link className="link text-xs" to="/login">
								Back to sign in
							</Link>
						</div>
					</form>
				</>
			)}
		</div>
	);
}
