import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/reset-password")({
	// The emailed link lands here with ?token=, or ?error= if it is no longer valid.
	validateSearch: z.object({
		token: z.string().optional(),
		error: z.string().optional(),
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

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!token) return;
		const newPassword = String(new FormData(e.currentTarget).get("password"));
		setPending(true);
		setError(null);
		const { error } = await authClient.resetPassword({ newPassword, token });
		setPending(false);
		if (error) {
			setError(
				error.message ?? "That link no longer works. Request a new one.",
			);
			return;
		}
		setDone(true);
		await router.invalidate();
	}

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
					<Link to="/login" className="btn-primary">
						Sign in
					</Link>
				</div>
			) : broken ? (
				<div className="mt-6 max-w-md space-y-4">
					<p className="m-0">
						This reset link is missing, already used or more than an hour old.
					</p>
					<Link to="/forgot-password" className="btn-primary">
						Send a new link
					</Link>
				</div>
			) : (
				<form onSubmit={onSubmit} className="mt-9 grid max-w-md gap-5">
					<label className="field">
						New password (8 characters or more)
						<input
							name="password"
							type="password"
							required
							minLength={8}
							autoComplete="new-password"
						/>
					</label>
					{error && (
						<p role="alert" className="m-0 text-xs text-destructive">
							{error}
						</p>
					)}
					<div>
						<button type="submit" className="btn-primary" disabled={pending}>
							{pending ? "Please wait…" : "Save new password"}
						</button>
					</div>
				</form>
			)}
		</div>
	);
}
