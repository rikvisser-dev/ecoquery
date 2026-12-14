import {
	type ErrorComponentProps,
	Link,
	useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { captureError } from "#/lib/analytics";

export function ErrorPage({ error }: ErrorComponentProps) {
	const router = useRouter();
	const unauthorized =
		error instanceof Error && error.message === "Unauthorized";

	useEffect(() => {
		if (!unauthorized) captureError(error);
	}, [error, unauthorized]);

	return (
		<div className="page-wrap py-28 text-center">
			<h1 className="display mt-4 text-6xl">
				{unauthorized ? <>Please sign in again</> : <>Something went wrong</>}
			</h1>
			<p className="mx-auto mt-4 max-w-md text-ink-soft">
				{unauthorized
					? "Your session has ended."
					: "The page hit an error. Your data is unaffected."}
			</p>
			<div className="mt-8 flex justify-center gap-4">
				{unauthorized ? (
					<Link to="/login" className="btn-primary">
						Sign in
					</Link>
				) : (
					<button
						type="button"
						className="btn-primary"
						onClick={() => router.invalidate()}
					>
						Try again
					</button>
				)}
				<Link to="/" className="btn-secondary">
					Back home
				</Link>
			</div>
		</div>
	);
}
