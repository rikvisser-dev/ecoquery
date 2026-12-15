import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AuthForm } from "#/components/auth-form";

export const Route = createFileRoute("/login")({
	validateSearch: z.object({ redirect: z.string().optional() }),
	beforeLoad: ({ context }) => {
		if (context.session) {
			throw redirect({ to: "/dashboard" });
		}
	},
	head: () => ({ meta: [{ title: "Sign in · EcoQuery" }] }),
	component: Login,
});

function Login() {
	const { redirect: to } = Route.useSearch();
	// Only allow same-site relative redirects
	const safe = to?.startsWith("/") && !to.startsWith("//") ? to : "/dashboard";
	return <AuthForm mode="signin" redirectTo={safe} />;
}
