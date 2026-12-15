import { describe, expect, it, vi } from "vitest";

import { ExpectedError, isReportable } from "./expected-error";
import {
	createErrorAdapter,
	isServerErrorCopy,
	ServerError,
} from "./server-error";

describe("errors crossing from server to browser", () => {
	it("reports the original on the way out and sends only the message", () => {
		const report = vi.fn();
		const adapter = createErrorAdapter(report);
		const original = new TypeError("D1 went away");

		expect(adapter.test(original)).toBe(true);
		const sent = adapter.toSerializable(original);

		expect(report).toHaveBeenCalledWith(original);
		expect(sent).toEqual({ message: "D1 went away" });
		expect(JSON.stringify(sent)).not.toContain("at ");
	});

	it("arrives in the browser as a ServerError with the same message", () => {
		const adapter = createErrorAdapter(vi.fn());
		const received = adapter.fromSerializable({ message: "Unauthorized" });

		expect(received).toBeInstanceOf(ServerError);
		expect(received).toBeInstanceOf(Error);
		expect(received.name).toBe("ServerError");
		expect(received.message).toBe("Unauthorized");
	});

	it("leaves values that are not errors to other serializers", () => {
		const adapter = createErrorAdapter(vi.fn());
		expect(adapter.test({ message: "not an error" })).toBe(false);
		expect(adapter.test("boom")).toBe(false);
	});
});

describe("isServerErrorCopy", () => {
	const exception = (type: string) => ({
		event: "$exception",
		properties: { $exception_list: [{ type, value: "boom" }] },
	});

	it("matches the browser's copy of a server error", () => {
		expect(isServerErrorCopy(exception("ServerError"))).toBe(true);
	});

	it("keeps errors the browser threw itself", () => {
		expect(isServerErrorCopy(exception("TypeError"))).toBe(false);
		expect(isServerErrorCopy(exception("Error"))).toBe(false);
	});

	it("keeps other events and malformed exceptions", () => {
		expect(isServerErrorCopy({ event: "$pageview", properties: {} })).toBe(
			false
		);
		expect(isServerErrorCopy({ event: "$exception" })).toBe(false);
	});
});

describe("isReportable", () => {
	it("reports unexpected errors", () => {
		expect(isReportable(new Error("boom"))).toBe(true);
		expect(isReportable(new TypeError("boom"))).toBe(true);
	});

	it("skips expected errors and thrown values that are not errors", () => {
		expect(isReportable(new ExpectedError("Unauthorized"))).toBe(false);
		expect(isReportable(new Response(null, { status: 302 }))).toBe(false);
		expect(isReportable("boom")).toBe(false);
	});
});
