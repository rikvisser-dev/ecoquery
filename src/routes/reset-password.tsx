import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { AuthLayout, FormAlert } from "#/components/auth-layout";
import { PasswordField } from "#/components/password-field";
import { authClient } from "#/lib/auth-client";
import { textParam } from "#/lib/search-params";
import { unlisted } from "#/lib/site";

const ResetPassword = () => {
	const { token, error: linkError } = Route.useSearch();
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [done, setDone] = useState(false);

	const onSubmit = useCallback(
		async (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			if (!token) {
				return;
			}
			const newPassword = String(new FormData(e.currentTarget).get("password"));
			setPending(true);
			setError(null);
			const { error: resetError } = await authClient.resetPassword({
				newPassword,
				token,
			});
			setPending(false);
			if (resetError) {
				setError(
					resetError.message ?? "That link no longer works. Request a new one."
				);
				return;
			}
			setDone(true);
			await router.invalidate();
		},
		[token, router]
	);

	const broken = !token || linkError;
	let state: "done" | "broken" | "form" = "form";
	if (done) {
		state = "done";
	} else if (broken) {
		state = "broken";
	}

	return (
		<AuthLayout
			footer={
				state === "done" ? undefined : (
					<Link className="link" to="/login">
						Back to sign in
					</Link>
				)
			}
			intro={
				state === "form"
					? "Saving it signs you out everywhere, so you sign in again with the new one."
					: undefined
			}
			kicker="Password reset"
			title={state === "done" ? "Password changed" : "Choose a new password"}
		>
			{state === "done" && (
				<div className="grid gap-6">
					<p className="m-0">
						You have been signed out everywhere. Sign in with the new password.
					</p>
					<Link className="btn-primary auth-submit" to="/login">
						Sign in
					</Link>
				</div>
			)}
			{state === "broken" && (
				<div className="grid gap-6">
					<FormAlert>
						This reset link is missing, already used or more than an hour old.
					</FormAlert>
					<Link className="btn-primary auth-submit" to="/forgot-password">
						Send a new link
					</Link>
				</div>
			)}
			{state === "form" && (
				<form className="grid gap-5" method="post" onSubmit={onSubmit}>
					<PasswordField
						autoComplete="new-password"
						hint="8 characters or more"
						label="New password"
					/>
					{Boolean(error) && <FormAlert>{error}</FormAlert>}
					<button
						className="btn-primary auth-submit"
						disabled={pending}
						type="submit"
					>
						{pending ? "Saving…" : "Save new password"}
					</button>
				</form>
			)}
		</AuthLayout>
	);
};

export const Route = createFileRoute("/reset-password")({
	// The emailed link lands here with ?token=, or ?error= if it is no longer valid.
	validateSearch: (
		search: Record<string, unknown>
	): { token?: string; error?: string } => ({
		token: textParam(search.token),
		error: textParam(search.error),
	}),
	head: () => unlisted("Choose a new password · EcoQuery"),
	component: ResetPassword,
});
