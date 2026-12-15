import { createFileRoute, redirect } from "@tanstack/react-router";

import { AuthForm } from "#/components/auth-form";

export const Route = createFileRoute("/signup")({
	beforeLoad: ({ context }) => {
		if (context.session) {
			throw redirect({ to: "/dashboard" });
		}
	},
	head: () => ({ meta: [{ title: "Create account · EcoQuery" }] }),
	component: () => <AuthForm mode="signup" />,
});
