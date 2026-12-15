import { Link } from "@tanstack/react-router";

export function NotFound() {
	return (
		<div className="page-wrap py-28 text-center">
			<div className="kicker">Error 404</div>
			<h1 className="display mt-4 text-6xl">Page not found</h1>
			<p className="text-ink-soft mt-4">That page doesn't exist.</p>
			<Link className="btn-primary mt-8" to="/">
				Back home
			</Link>
		</div>
	);
}
