import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { authClient } from "#/lib/auth-client";

export function AuthForm({
	mode,
	redirectTo = "/dashboard",
}: {
	mode: "signin" | "signup";
	redirectTo?: string;
}) {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const email = String(form.get("email"));
		const password = String(form.get("password"));
		setPending(true);
		setError(null);

		const { error } =
			mode === "signup"
				? await authClient.signUp.email({
						email,
						password,
						name: String(form.get("name")),
					})
				: await authClient.signIn.email({ email, password });

		setPending(false);
		if (error) {
			setError(error.message ?? "Something went wrong");
			return;
		}
		await router.invalidate();
		await router.navigate({ to: redirectTo });
	}

	const isSignup = mode === "signup";

	return (
		<div className="page-wrap py-16">
			<h1 className="display text-5xl sm:text-6xl">
				{isSignup ? "Create an account" : "Sign in"}
			</h1>
			<p className="mt-5 max-w-md text-ink-soft">
				{isSignup ? (
					<>
						An account keeps your logged usage and imports. It stores counts,
						never the text of your chats.{" "}
						<Link to="/privacy" className="link text-ink">
							What is stored
						</Link>
					</>
				) : (
					"Use the email and password you signed up with."
				)}
			</p>

			<form onSubmit={onSubmit} className="mt-9 grid max-w-md gap-5">
				{isSignup && (
					<label className="field">
						Name
						<input name="name" required autoComplete="name" />
					</label>
				)}
				<label className="field">
					Email
					<input name="email" type="email" required autoComplete="email" />
				</label>
				<label className="field">
					Password{isSignup && " (8 characters or more)"}
					<input
						name="password"
						type="password"
						required
						minLength={8}
						autoComplete={isSignup ? "new-password" : "current-password"}
					/>
				</label>
				{error && (
					<p role="alert" className="m-0 text-xs text-destructive">
						{error}
					</p>
				)}
				<div className="mt-1 flex flex-wrap items-center gap-6">
					<button type="submit" className="btn-primary" disabled={pending}>
						{pending ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
					</button>
					<span className="text-xs">
						{!isSignup && (
							<>
								<Link to="/forgot-password" className="link">
									Forgot password?
								</Link>
								{" · "}
							</>
						)}
						{isSignup ? (
							<>
								Have an account?{" "}
								<Link to="/login" className="link">
									Sign in
								</Link>
							</>
						) : (
							<>
								No account?{" "}
								<Link to="/signup" className="link">
									Create one
								</Link>
							</>
						)}
					</span>
				</div>
			</form>
		</div>
	);
}
