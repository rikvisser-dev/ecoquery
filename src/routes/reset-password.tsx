import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { authClient } from "#/lib/auth-client";
import { textParam } from "#/lib/search-params";

export const Route = createFileRoute("/reset-password")({
	// The emailed link lands here with ?token=, or ?error= if it is no longer valid.
	validateSearch: (
		search: Record<string, unknown>
	): { token?: string; error?: string } => ({
		token: textParam(search.token),
		error: textParam(search.error),
	}),
	head: () => ({ meta: [{ title: "Choose a new password · EcoQuery" }] }),
	component: ResetPassword,
});

function ResetPassword() {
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

	return (
		<div className="page-wrap py-16">
			<h1 className="display text-5xl sm:text-6xl">
				{done ? "Password changed" : "Choose a new password"}
			</h1>
			{done ? (
				<div className="mt-6 max-w-md space-y-4">
					<p className="m-0">
						You have been signed out everywhere. Sign in with the new password.
					</p>
					<Link className="btn-primary" to="/login">
						Sign in
					</Link>
				</div>
			) : null}
			{!done && broken ? (
				<div className="mt-6 max-w-md space-y-4">
					<p className="m-0">
						This reset link is missing, already used or more than an hour old.
					</p>
					<Link className="btn-primary" to="/forgot-password">
						Send a new link
					</Link>
				</div>
			) : null}
			{done || broken ? null : (
				<form
					className="mt-9 grid max-w-md gap-5"
					method="post"
					onSubmit={onSubmit}
				>
					<label className="field">
						New password (8 characters or more)
						<input
							autoComplete="new-password"
							minLength={8}
							name="password"
							required
							type="password"
						/>
					</label>
					{Boolean(error) && (
						<p className="text-destructive m-0 text-xs" role="alert">
							{error}
						</p>
					)}
					<div>
						<button className="btn-primary" disabled={pending} type="submit">
							{pending ? "Please wait…" : "Save new password"}
						</button>
					</div>
				</form>
			)}
		</div>
	);
}
