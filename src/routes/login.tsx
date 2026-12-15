import { createFileRoute, redirect } from "@tanstack/react-router";

import { AuthForm } from "#/components/auth-form";
import { textParam } from "#/lib/search-params";

const Login = () => {
	const { error, redirect: to } = Route.useSearch();
	// Only allow same-site relative redirects
	const safe = to?.startsWith("/") && !to.startsWith("//") ? to : "/dashboard";
	return <AuthForm githubError={error} mode="signin" redirectTo={safe} />;
};

export const Route = createFileRoute("/login")({
	validateSearch: (
		search: Record<string, unknown>
	): { error?: string; redirect?: string } => ({
		// Set when signing in with GitHub didn't work
		error: textParam(search.error),
		redirect: textParam(search.redirect),
	}),
	beforeLoad: ({ context }) => {
		if (context.session) {
			throw redirect({ to: "/dashboard" });
		}
	},
	head: () => ({ meta: [{ title: "Sign in · EcoQuery" }] }),
	component: Login,
});
