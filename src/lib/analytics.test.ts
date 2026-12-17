import type { BeforeSendFn, CaptureResult, PostHog } from "posthog-js";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";

import { SITE_URL } from "#/lib/site";

import { initAnalytics, setSignedIn, track } from "./analytics";

const posthog = vi.hoisted(() => ({
	init: vi.fn<PostHog["init"]>(),
	capture: vi.fn<PostHog["capture"]>(),
	captureException: vi.fn<PostHog["captureException"]>(),
	set_config: vi.fn<PostHog["set_config"]>(),
}));

// A stand-in for the few methods analytics calls, not a whole client
vi.mock<{ default: unknown }>(import("posthog-js"), () => ({
	default: posthog,
}));
vi.mock(import("posthog-js/dist/exception-autocapture"), () => ({}));
vi.mock(import("posthog-js/dist/web-vitals"), () => ({}));
vi.mock(import("posthog-js/dist/dead-clicks-autocapture"), () => ({}));

/** An event as PostHog hands it to before_send. */
const event = (
	name: string,
	properties: Record<string, unknown> = {}
): CaptureResult => ({ uuid: "0", event: name, properties });

describe("analytics audience", () => {
	/** The before_send hook analytics gives PostHog. */
	let beforeSend: BeforeSendFn;
	/** What analytics started PostHog with. */
	let config: Parameters<PostHog["init"]>[1];

	beforeAll(async () => {
		// Analytics runs only in a production browser on the live site
		vi.stubGlobal("window", globalThis);
		vi.stubGlobal("location", new URL(SITE_URL));
		vi.stubEnv("DEV", false);
		vi.stubEnv("VITE_RELEASE", "abc1234");
		await initAnalytics();
		config = posthog.init.mock.lastCall?.[1];
		const hook = config?.before_send;
		if (typeof hook !== "function") {
			throw new TypeError("PostHog was started without a before_send hook");
		}
		beforeSend = hook;
	});

	beforeEach(() => {
		setSignedIn(false);
		posthog.capture.mockClear();
	});

	afterAll(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it("marks events from a tab that isn't signed in as from a visitor", () => {
		const sent = beforeSend(event("$pageview"));
		expect(sent?.properties.audience).toBe("visitor");
	});

	it("marks events from a signed-in tab as signed in", () => {
		setSignedIn(true);
		const sent = beforeSend(event("$autocapture"));
		expect(sent?.properties.audience).toBe("signed_in");
	});

	it("follows the session as it changes", () => {
		setSignedIn(true);
		setSignedIn(false);
		const sent = beforeSend(event("$pageview"));
		expect(sent?.properties.audience).toBe("visitor");
	});

	it("fixes a tracked event's audience when it is tracked, not when it is sent", async () => {
		setSignedIn(true);
		track("signed_out");
		// Signing out flips the tab to a visitor straight after
		setSignedIn(false);
		await initAnalytics();

		expect(posthog.capture).toHaveBeenCalledWith("signed_out", {
			audience: "signed_in",
		});
		const sent = beforeSend(event("signed_out", { audience: "signed_in" }));
		expect(sent?.properties.audience).toBe("signed_in");
	});

	it("sends a tracked event's own properties along", async () => {
		setSignedIn(true);
		track("signed_up", { method: "email" });
		await initAnalytics();
		expect(posthog.capture).toHaveBeenCalledWith("signed_up", {
			method: "email",
			audience: "signed_in",
		});
	});

	it("still strips query strings and drops copies of server errors", () => {
		const page = beforeSend(
			event("$pageview", {
				$current_url: "https://ecoquery.eu/reset-password?token=secret",
			})
		);
		expect(page?.properties).toStrictEqual({
			$current_url: "https://ecoquery.eu/reset-password",
			audience: "visitor",
			release: "abc1234",
		});

		const serverCopy = event("$exception", {
			$exception_list: [{ type: "ServerError", value: "Unauthorized" }],
		});
		expect(beforeSend(serverCopy)).toBeNull();
	});

	it("sends clicks without their text while signed in", async () => {
		// Started as a visitor, whose clicks keep their text
		expect(config).toMatchObject({ mask_all_text: false });

		setSignedIn(true);
		await initAnalytics();
		expect(posthog.set_config).toHaveBeenLastCalledWith({
			mask_all_text: true,
		});

		setSignedIn(false);
		await initAnalytics();
		expect(posthog.set_config).toHaveBeenLastCalledWith({
			mask_all_text: false,
		});
	});

	it("starts PostHog with web vitals and dead clicks, which it can't fetch itself", () => {
		expect(config).toMatchObject({
			disable_external_dependency_loading: true,
			capture_performance: { web_vitals: true },
			capture_dead_clicks: true,
		});
	});
});

describe("analytics off the live site", () => {
	afterAll(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it.each([
		"http://localhost:4173",
		"https://f39d0b03-ecoquery.rivi-software.workers.dev",
	])("sends nothing from %s", (origin) => {
		vi.stubGlobal("window", globalThis);
		vi.stubGlobal("location", new URL(origin));
		vi.stubEnv("DEV", false);
		expect(initAnalytics()).toBeUndefined();
	});
});
