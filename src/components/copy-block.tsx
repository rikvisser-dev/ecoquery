import { useCallback, useState } from "react";

import { NO_CAPTURE, track } from "#/lib/analytics";

/** Text to copy, such as a command or a prompt, with a Copy button. */
export const CopyBlock = ({
	label,
	text,
	hint,
	trackAs,
	wrap = false,
}: {
	label: string;
	text: string;
	hint?: React.ReactNode;
	/** Sends `setup_copied` with this as `what` when copied, never the text. */
	trackAs?: string;
	/** Wrap long lines and cap the height, for prose such as a prompt. */
	wrap?: boolean;
}) => {
	const [copied, setCopied] = useState(false);
	const copy = useCallback(async () => {
		await navigator.clipboard.writeText(text);
		setCopied(true);
		if (trackAs) {
			track("setup_copied", { what: trackAs });
		}
	}, [text, trackAs]);
	const layout = wrap
		? "max-h-72 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere]"
		: "overflow-x-auto whitespace-pre";
	return (
		<div className="grid gap-1.5">
			<div className="flex items-center justify-between gap-3">
				<span className="text-[10.5px] tracking-[0.14em] uppercase">
					{label}
				</span>
				<button className="link text-[11px]" onClick={copy} type="button">
					{copied ? "Copied ✓" : "Copy"}
				</button>
			</div>
			{hint !== undefined && (
				<p className="text-ink-soft m-0 text-[11px]">{hint}</p>
			)}
			<pre
				className={`bg-shade m-0 border-2 p-3 text-[11px] leading-relaxed ${layout} ${NO_CAPTURE}`}
			>
				{text}
			</pre>
		</div>
	);
};
