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

import type { AnalyticsPerson } from "./analytics";
import {
	chooseRecordings,
	initAnalytics,
	maskReplayText,
	setPerson,
	track,
} from "./analytics";

const posthog = vi.hoisted(() => ({
	init: vi.fn<PostHog["init"]>(),
	capture: vi.fn<PostHog["capture"]>(),
	captureException: vi.fn<PostHog["captureException"]>(),
	set_config: vi.fn<PostHog["set_config"]>(),
	identify: vi.fn<PostHog["identify"]>(),
	reset: vi.fn<PostHog["reset"]>(),
	_isIdentified: vi.fn<PostHog["_isIdentified"]>(() => false),
	get_explicit_consent_status: vi.fn<PostHog["get_explicit_consent_status"]>(
		() => "pending"
	),
	opt_in_capturing: vi.fn<PostHog["opt_in_capturing"]>(),
	opt_out_capturing: vi.fn<PostHog["opt_out_capturing"]>(),
	startSessionRecording: vi.fn<PostHog["startSessionRecording"]>(),
	stopSessionRecording: vi.fn<PostHog["stopSessionRecording"]>(),
}));

// A stand-in for the few methods analytics calls, not a whole client
vi.mock<{ default: unknown }>(import("posthog-js"), () => ({
	default: posthog,
}));
vi.mock(import("posthog-js/dist/exception-autocapture"), () => ({}));
vi.mock(import("posthog-js/dist/web-vitals"), () => ({}));
vi.mock(import("posthog-js/dist/dead-clicks-autocapture"), () => ({}));
vi.mock(import("posthog-js/dist/posthog-recorder"), () => ({}));

/** A signed-in person, a test account. */
const PERSON: AnalyticsPerson = {
	id: "user-1",
	name: "Test Person",
	email: "test@example.com",
	createdAt: "2026-01-02T00:00:00.000Z",
	analyticsAnonymous: false,
};
const ANONYMOUS: AnalyticsPerson = { ...PERSON, analyticsAnonymous: true };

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

	beforeEach(async () => {
		setPerson(null);
		await initAnalytics();
		vi.clearAllMocks();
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
		setPerson(PERSON);
		const sent = beforeSend(event("$autocapture"));
		expect(sent?.properties.audience).toBe("signed_in");
	});

	it("follows the session as it changes", () => {
		setPerson(PERSON);
		setPerson(null);
		const sent = beforeSend(event("$pageview"));
		expect(sent?.properties.audience).toBe("visitor");
	});

	it("fixes a tracked event's audience when it is tracked, not when it is sent", async () => {
		setPerson(PERSON);
		track("signed_out");
		// Signing out flips the tab to a visitor straight after
		setPerson(null);
		await initAnalytics();

		expect(posthog.capture).toHaveBeenCalledWith("signed_out", {
			audience: "signed_in",
		});
		const sent = beforeSend(event("signed_out", { audience: "signed_in" }));
		expect(sent?.properties.audience).toBe("signed_in");
	});

	it("sends a tracked event's own properties along", async () => {
		setPerson(PERSON);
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

		setPerson(PERSON);
		await initAnalytics();
		expect(posthog.set_config).toHaveBeenLastCalledWith({
			mask_all_text: true,
		});

		setPerson(null);
		await initAnalytics();
		expect(posthog.set_config).toHaveBeenLastCalledWith({
			mask_all_text: false,
		});
	});

	it("starts PostHog with web vitals, dead clicks, heatmaps and recordings, which it can't fetch itself", () => {
		expect(config).toMatchObject({
			disable_external_dependency_loading: true,
			capture_performance: { web_vitals: true },
			capture_dead_clicks: true,
			capture_heatmaps: true,
		});
	});

	it("stays cookieless until someone allows recordings, and counts them meanwhile", () => {
		expect(config).toMatchObject({
			cookieless_mode: "on_reject",
			opt_out_capturing_by_default: true,
		});
	});

	it("never asks for feature flags, whose request carries the first page's full URL", () => {
		expect(config).toMatchObject({
			advanced_disable_feature_flags: true,
			advanced_disable_feature_flags_on_first_load: true,
		});
		expect(config).not.toHaveProperty("advanced_disable_flags", true);
	});

	it("strips query strings from the addresses inside recordings", () => {
		const sent = beforeSend(
			event("$snapshot", {
				$snapshot_data: [
					{
						type: 4,
						data: { href: "https://ecoquery.eu/reset-password?token=secret" },
					},
				],
			})
		);
		expect(sent?.properties.$snapshot_data).toStrictEqual([
			{ type: 4, data: { href: "https://ecoquery.eu/reset-password" } },
		]);
	});

	it("records no inputs, and no text once signed in", () => {
		// Recording waits for the recorder, which loads only once allowed
		expect(config).toMatchObject({ disable_session_recording: true });
		expect(config?.session_recording).toMatchObject({
			maskAllInputs: true,
			maskTextSelector: "*",
			blockClass: "ph-no-capture",
		});
		expect(maskReplayText("Carbon per prompt")).toBe("Carbon per prompt");
		setPerson(PERSON);
		expect(maskReplayText("Test Person")).toBe("**** ******");
	});

	it("identifies a signed-in person by account id, with name and email", async () => {
		setPerson(PERSON);
		await initAnalytics();
		expect(posthog.identify).toHaveBeenCalledWith(
			"user-1",
			{ name: "Test Person", email: "test@example.com" },
			{ signed_up_at: "2026-01-02T00:00:00.000Z" }
		);
	});

	it("doesn't identify someone who keeps their analytics anonymous", async () => {
		setPerson(ANONYMOUS);
		await initAnalytics();
		expect(posthog.identify).not.toHaveBeenCalled();
		expect(posthog.set_config).toHaveBeenLastCalledWith({
			mask_all_text: true,
		});
	});

	it("forgets the person on sign-out, keeping the browser's answer about recordings", async () => {
		posthog._isIdentified.mockReturnValue(true);
		posthog.get_explicit_consent_status.mockReturnValue("granted");
		setPerson(null);
		await initAnalytics();
		expect(posthog.reset).toHaveBeenCalledOnce();
		expect(posthog.opt_in_capturing).toHaveBeenCalledWith({
			captureEventName: false,
		});
		posthog._isIdentified.mockReturnValue(false);
		posthog.get_explicit_consent_status.mockReturnValue("pending");
	});

	it("forgets the person when they make their analytics anonymous", async () => {
		posthog._isIdentified.mockReturnValue(true);
		setPerson(ANONYMOUS);
		await initAnalytics();
		expect(posthog.reset).toHaveBeenCalledOnce();
		expect(posthog.identify).not.toHaveBeenCalled();
		posthog._isIdentified.mockReturnValue(false);
	});

	it("saves the answer about recordings", async () => {
		await chooseRecordings(true);
		expect(posthog.opt_in_capturing).toHaveBeenCalledWith({
			captureEventName: "recordings_allowed",
		});
		expect(posthog.startSessionRecording).toHaveBeenCalledOnce();
		await chooseRecordings(false);
		expect(posthog.stopSessionRecording).toHaveBeenCalledOnce();
		expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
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
