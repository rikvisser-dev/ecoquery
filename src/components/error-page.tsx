import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { captureError } from "#/lib/analytics";

export function ErrorPage({ error }: ErrorComponentProps) {
	const router = useRouter();
	const unauthorized =
		error instanceof Error && error.message === "Unauthorized";

	const retry = useCallback(() => router.invalidate(), [router]);

	useEffect(() => {
		if (!unauthorized) {
			captureError(error);
		}
	}, [error, unauthorized]);

	return (
		<div className="page-wrap py-28 text-center">
			<h1 className="display mt-4 text-6xl">
				{unauthorized ? <>Please sign in again</> : <>Something went wrong</>}
			</h1>
			<p className="text-ink-soft mx-auto mt-4 max-w-md">
				{unauthorized
					? "Your session has ended."
					: "The page hit an error. Your data is unaffected."}
			</p>
			<div className="mt-8 flex justify-center gap-4">
				{unauthorized ? (
					<Link className="btn-primary" to="/login">
						Sign in
					</Link>
				) : (
					<button className="btn-primary" onClick={retry} type="button">
						Try again
					</button>
				)}
				<Link className="btn-secondary" to="/">
					Back home
				</Link>
			</div>
		</div>
	);
}
