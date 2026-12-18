import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { track } from "#/lib/analytics";
import type { PageKey } from "#/lib/site";
import { absoluteUrl, PAGES } from "#/lib/site";

const subscribe = () => () => {
	// Nothing to unsubscribe from: whether the browser can share never changes.
};

/**
 * Share links for a public page. Plain links, no third-party scripts: nothing
 * loads from those sites until someone clicks. The device's own share sheet
 * is offered where the browser has one.
 */
export const ShareBar = ({
	page,
	className = "",
}: {
	page: PageKey;
	className?: string;
}) => {
	const { path, title, shareText } = PAGES[page];
	const url = absoluteUrl(path);
	// False on the server and while hydrating, so both renders agree.
	const canShare = useSyncExternalStore(
		subscribe,
		() => typeof navigator.share === "function",
		() => false
	);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (!copied) {
			return;
		}
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);

	const u = encodeURIComponent(url);
	const t = encodeURIComponent(shareText);
	const links = [
		["Bluesky", `https://bsky.app/intent/compose?text=${t}%20${u}`],
		["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
		["X", `https://x.com/intent/post?text=${t}&url=${u}`],
		["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
		[
			"Email",
			`mailto:?subject=${encodeURIComponent(title)}&body=${t}%0A%0A${u}`,
		],
	] as const;

	const copy = useCallback(async () => {
		try {
			await navigator.clipboard.writeText(url);
			setCopied(true);
			track("shared", { page, via: "copy" });
		} catch {
			// Clipboard blocked (insecure origin or denied): fall back to a prompt.
			// oxlint-disable-next-line no-alert -- the only way left to hand over the link
			window.prompt("Copy this link", url);
		}
	}, [page, url]);

	const nativeShare = useCallback(async () => {
		try {
			await navigator.share({ title, text: shareText, url });
			track("shared", { page, via: "device" });
		} catch {
			// Dismissed by the user: nothing to do.
		}
	}, [page, title, shareText, url]);

	const item =
		"data border-2 px-2.5 py-0.5 hover:bg-ink hover:text-paper cursor-pointer bg-transparent text-ink";

	return (
		<div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
			<span className="caption mr-2">Share</span>
			{Boolean(canShare) && (
				<button className={item} onClick={nativeShare} type="button">
					Share…
				</button>
			)}
			<button className={item} onClick={copy} type="button">
				<span aria-live="polite">{copied ? "Copied ✓" : "Copy link"}</span>
			</button>
			{links.map(([name, href]) => (
				<a
					className={item}
					href={href}
					key={name}
					onClick={() => track("shared", { page, via: name })}
					rel="noopener noreferrer"
					target={name === "Email" ? undefined : "_blank"}
				>
					{name}
				</a>
			))}
		</div>
	);
};
