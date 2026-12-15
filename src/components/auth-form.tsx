import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import {
	AuthLayout,
	ForgotPasswordLink,
	FormAlert,
} from "#/components/auth-layout";
import { PasswordField } from "#/components/password-field";
import { authClient } from "#/lib/auth-client";

const SUBMIT_LABEL = {
	signin: { idle: "Sign in", pending: "Signing in…" },
	signup: { idle: "Create account", pending: "Creating account…" },
} as const;

export const AuthForm = ({
	mode,
	redirectTo = "/dashboard",
}: {
	mode: "signin" | "signup";
	redirectTo?: string;
}) => {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const isSignup = mode === "signup";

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
			// A navigation runs every route's beforeLoad again, the root's too, so
			// the new session loads on the way. router.invalidate() would also rerun
			// this page's own "signed in already" redirect to /dashboard, which
			// raced this one and could win.
			await router.navigate({ to: redirectTo });
		},
		[mode, redirectTo, router]
	);

	return (
		<AuthLayout
			footer={
				isSignup ? (
					<>
						Have an account?{" "}
						<Link className="link" to="/login">
							Sign in
						</Link>
					</>
				) : (
					<>
						New here?{" "}
						<Link className="link" to="/signup">
							Create an account
						</Link>
					</>
				)
			}
			intro={
				isSignup ? (
					<>
						An account keeps your logged usage and imports. It stores counts,
						never the text of your chats.{" "}
						<Link className="link text-ink" to="/privacy">
							What is stored
						</Link>
					</>
				) : (
					"Use the email and password you signed up with."
				)
			}
			kicker={isSignup ? "New account" : "Welcome back"}
			title={isSignup ? "Create an account" : "Sign in"}
		>
			<form className="grid gap-5" method="post" onSubmit={onSubmit}>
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
				<PasswordField
					action={isSignup ? undefined : <ForgotPasswordLink />}
					autoComplete={isSignup ? "new-password" : "current-password"}
					hint={isSignup ? "8 characters or more" : undefined}
				/>
				{Boolean(error) && <FormAlert>{error}</FormAlert>}
				<button
					className="btn-primary auth-submit"
					disabled={pending}
					type="submit"
				>
					{SUBMIT_LABEL[mode][pending ? "pending" : "idle"]}
				</button>
			</form>
		</AuthLayout>
	);
};
