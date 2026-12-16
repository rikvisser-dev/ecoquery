import { createFileRoute, redirect } from "@tanstack/react-router";

import { AuthForm } from "#/components/auth-form";
import { textParam } from "#/lib/search-params";
import { unlisted } from "#/lib/site";

const Signup = () => {
	const { error } = Route.useSearch();
	// New accounts start in the setup wizard
	return <AuthForm githubError={error} mode="signup" redirectTo="/welcome" />;
};

export const Route = createFileRoute("/signup")({
	validateSearch: (search: Record<string, unknown>): { error?: string } => ({
		// Set when signing up with GitHub didn't work
		error: textParam(search.error),
	}),
	beforeLoad: ({ context }) => {
		if (context.session) {
			throw redirect({ to: "/dashboard" });
		}
	},
	head: () => unlisted("Create account · EcoQuery"),
	component: Signup,
});
