import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";

import { chooseRecordings, recordingsChoice } from "#/lib/analytics";

type Choice = Awaited<ReturnType<typeof recordingsChoice>>;

/**
 * This browser's answer about session recordings, once PostHog has loaded.
 * Undefined until then, and wherever analytics doesn't run (local builds and
 * previews), so nothing about recordings shows there.
 */
export const useRecordingsChoice = () => {
	const [choice, setChoice] = useState<Choice>();
	useEffect(() => {
		let current = true;
		const load = async () => {
			const answer = await recordingsChoice();
			if (current) {
				setChoice(answer);
			}
		};
		void load();
		return () => {
			current = false;
		};
	}, []);
	const choose = useCallback((allow: boolean) => {
		setChoice(allow ? "granted" : "denied");
		void chooseRecordings(allow);
	}, []);
	return { choice, choose };
};

/** What a recording holds, the same wherever someone is asked. */
const WHAT_IS_RECORDED =
	"Recordings show where people get stuck. Everything typed into a form is hidden, and once you're signed in, so is all text on the page.";

/**
 * Asks once, at the foot of the window, whether this browser may be recorded.
 * Until it's answered the site stays cookieless, as it does after a no.
 */
export const RecordingsBanner = () => {
	const { choice, choose } = useRecordingsChoice();
	if (choice !== "pending") {
		return null;
	}
	return (
		<section
			aria-labelledby="recordings-banner-title"
			className="panel fixed inset-x-3 bottom-3 z-30 mx-auto grid max-w-xl gap-3 p-4 shadow-[4px_4px_0_var(--color-ink)] sm:p-5"
		>
			<h2 className="m-0 text-[15px] font-bold" id="recordings-banner-title">
				May we record your visits?
			</h2>
			<p className="text-ink-soft m-0 text-sm">
				{WHAT_IS_RECORDED} Saying yes stores a cookie.{" "}
				<Link className="link" to="/privacy">
					What&apos;s stored
				</Link>
			</p>
			<div className="flex flex-wrap gap-3">
				<button
					className="btn-primary"
					onClick={() => choose(true)}
					type="button"
				>
					Allow recordings
				</button>
				<button
					className="btn-secondary"
					onClick={() => choose(false)}
					type="button"
				>
					No thanks
				</button>
			</div>
		</section>
	);
};

/**
 * Shows this browser's answer about recordings and lets it be changed, on the
 * privacy page and in Settings. Shows nothing where analytics doesn't run.
 */
export const RecordingsSwitch = ({ heading }: { heading?: ReactNode }) => {
	const { choice, choose } = useRecordingsChoice();
	if (choice === undefined) {
		return null;
	}
	const allowed = choice === "granted";
	return (
		<div className="grid gap-3">
			{heading}
			<p className="m-0 text-sm">
				{allowed
					? "This browser allows session recordings."
					: "This browser doesn't allow session recordings."}{" "}
				<span className="text-ink-soft">{WHAT_IS_RECORDED}</span>
			</p>
			<div>
				<button
					className="btn-secondary"
					onClick={() => choose(!allowed)}
					type="button"
				>
					{allowed ? "Stop recordings" : "Allow recordings"}
				</button>
			</div>
		</div>
	);
};
