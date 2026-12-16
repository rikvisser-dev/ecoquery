import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { AuthLayout, FormAlert } from "#/components/auth-layout";
import { authClient } from "#/lib/auth-client";
import { unlisted } from "#/lib/site";

const ForgotPassword = () => {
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
		<AuthLayout
			footer={
				<Link className="link" to="/login">
					Back to sign in
				</Link>
			}
			intro={
				sentTo
					? undefined
					: "Enter the email you signed up with and we'll send a link to choose a new password."
			}
			kicker="Password reset"
			title={sentTo ? "Check your inbox" : "Reset your password"}
		>
			{sentTo ? (
				<div className="grid gap-4">
					<p className="m-0">
						If <strong className="break-all">{sentTo}</strong> has an account, a
						reset link is on its way. It works for one hour.
					</p>
					<p className="text-ink-soft m-0">
						Nothing after a few minutes? Check the spam folder, or the spelling
						of the address.
					</p>
				</div>
			) : (
				<form className="grid gap-5" method="post" onSubmit={onSubmit}>
					<label className="field">
						Email
						<input autoComplete="email" name="email" required type="email" />
					</label>
					{Boolean(error) && <FormAlert>{error}</FormAlert>}
					<button
						className="btn-primary auth-submit"
						disabled={pending}
						type="submit"
					>
						{pending ? "Sending…" : "Send reset link"}
					</button>
				</form>
			)}
		</AuthLayout>
	);
};

export const Route = createFileRoute("/forgot-password")({
	head: () => unlisted("Reset password · EcoQuery"),
	component: ForgotPassword,
});
