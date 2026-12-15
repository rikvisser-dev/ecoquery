import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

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
	const isSignup = mode === "signup";
	let submitLabel = isSignup ? "Create account" : "Sign in";
	if (pending) {
		submitLabel = "Please wait…";
	}

	const onSubmit = useCallback(
		async (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const form = new FormData(e.currentTarget);
			const email = String(form.get("email"));
			const password = String(form.get("password"));
			setPending(true);
			setError(null);

			const { error: authError } =
				mode === "signup"
					? await authClient.signUp.email({
							email,
							password,
							name: String(form.get("name")),
						})
					: await authClient.signIn.email({ email, password });

			setPending(false);
			if (authError) {
				setError(authError.message ?? "Something went wrong");
				return;
			}
			await router.invalidate();
			await router.navigate({ to: redirectTo });
		},
		[mode, redirectTo, router]
	);

	return (
		<div className="page-wrap py-16">
			<h1 className="display text-5xl sm:text-6xl">
				{isSignup ? "Create an account" : "Sign in"}
			</h1>
			<p className="text-ink-soft mt-5 max-w-md">
				{isSignup ? (
					<>
						An account keeps your logged usage and imports. It stores counts,
						never the text of your chats.{" "}
						<Link className="link text-ink" to="/privacy">
							What is stored
						</Link>
					</>
				) : (
					"Use the email and password you signed up with."
				)}
			</p>

			<form
				className="mt-9 grid max-w-md gap-5"
				method="post"
				onSubmit={onSubmit}
			>
				{isSignup && (
					<label className="field">
						Name
						<input autoComplete="name" name="name" required />
					</label>
				)}
				<label className="field">
					Email
					<input autoComplete="email" name="email" required type="email" />
				</label>
				<label className="field">
					Password{isSignup && " (8 characters or more)"}
					<input
						autoComplete={isSignup ? "new-password" : "current-password"}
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
				<div className="mt-1 flex flex-wrap items-center gap-6">
					<button className="btn-primary" disabled={pending} type="submit">
						{submitLabel}
					</button>
					<span className="text-xs">
						{!isSignup && (
							<>
								<Link className="link" to="/forgot-password">
									Forgot password?
								</Link>
								{" · "}
							</>
						)}
						{isSignup ? (
							<>
								Have an account?{" "}
								<Link className="link" to="/login">
									Sign in
								</Link>
							</>
						) : (
							<>
								No account?{" "}
								<Link className="link" to="/signup">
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
