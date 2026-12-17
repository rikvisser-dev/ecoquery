import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile in the browser. The script loads from Cloudflare the
 * first time a form needs it, so pages without one load nothing extra.
 * https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
 */

const SCRIPT_URL =
	"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The parts of Turnstile's browser API used here. */
interface TurnstileApi {
	remove: (widgetId: string) => void;
	render: (
		container: HTMLElement,
		options: {
			action: string;
			/** Only appear when Cloudflare needs the visitor to click. */
			appearance: "interaction-only";
			"after-interactive-callback": () => void;
			"before-interactive-callback": () => void;
			callback: () => void;
			"error-callback": () => void;
			"expired-callback": () => void;
			sitekey: string;
			size: "flexible";
			theme: "light";
		}
	) => string | null | undefined;
	reset: (widgetId: string) => void;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

let loading: Promise<TurnstileApi> | undefined;

/** Adds Cloudflare's script once. A failed load is tried again next time. */
const loadTurnstile = (): Promise<TurnstileApi> => {
	// oxlint-disable-next-line promise/avoid-new -- waits on the script's load event, which has no promise form
	loading ??= new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src = SCRIPT_URL;
		script.async = true;
		script.addEventListener("load", () => {
			if (window.turnstile) {
				resolve(window.turnstile);
			} else {
				reject(new Error("Turnstile's script loaded without its API"));
			}
		});
		script.addEventListener("error", () => {
			loading = undefined;
			script.remove();
			reject(new Error("Turnstile's script failed to load"));
		});
		// The Workers types give Element HTMLRewriter's append(), which takes no nodes and hides the DOM's
		// oxlint-disable-next-line unicorn/prefer-dom-node-append
		document.head.appendChild(script);
	});
	return loading;
};

/**
 * - `checking`: no token yet; Turnstile is working, or waiting for a click.
 * - `passed`: the surrounding form has a token in `cf-turnstile-response`.
 * - `failed`: the script or the check failed. Turnstile retries on its own.
 */
export type TurnstileStatus = "checking" | "passed" | "failed";

/**
 * Renders a Turnstile widget into the element given `container`, inside a
 * form, which then sends its token as `cf-turnstile-response`. Tokens work
 * once: call `reset` after each attempt to send, for a fresh one.
 */
export const useTurnstile = ({
	sitekey,
	action,
}: {
	action: string;
	sitekey: string;
}) => {
	const container = useRef<HTMLDivElement>(null);
	const widget = useRef<{ api: TurnstileApi; id: string }>(undefined);
	const [status, setStatus] = useState<TurnstileStatus>("checking");
	/** Whether the widget is showing, waiting for the visitor to click it. */
	const [needsClick, setNeedsClick] = useState(false);

	useEffect(() => {
		let unmounted = false;
		const mount = async () => {
			try {
				const api = await loadTurnstile();
				if (unmounted || !container.current) {
					return;
				}
				const id = api.render(container.current, {
					sitekey,
					action,
					appearance: "interaction-only",
					size: "flexible",
					theme: "light",
					callback: () => setStatus("passed"),
					"expired-callback": () => setStatus("checking"),
					"before-interactive-callback": () => setNeedsClick(true),
					"after-interactive-callback": () => setNeedsClick(false),
					// Having this stops Turnstile throwing. Returning nothing keeps its
					// console warning, which names the error code.
					"error-callback": () => setStatus("failed"),
				});
				if (id) {
					widget.current = { api, id };
				}
			} catch {
				if (!unmounted) {
					setStatus("failed");
				}
			}
		};
		void mount();
		return () => {
			unmounted = true;
			if (widget.current) {
				widget.current.api.remove(widget.current.id);
				widget.current = undefined;
			}
		};
	}, [action, sitekey]);

	const reset = useCallback(() => {
		if (widget.current) {
			widget.current.api.reset(widget.current.id);
			setStatus("checking");
			setNeedsClick(false);
		}
	}, []);

	return { container, needsClick, status, reset };
};
