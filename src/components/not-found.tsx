import { Link } from "@tanstack/react-router";

export function NotFound() {
	return (
		<div className="page-wrap py-28 text-center">
			<div className="kicker">Error 404</div>
			<h1 className="display mt-4 text-6xl">Page not found</h1>
			<p className="mt-4 text-ink-soft">That page doesn't exist.</p>
			<Link to="/" className="btn-primary mt-8">
				Back home
			</Link>
		</div>
	);
}
