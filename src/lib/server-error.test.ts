import { describe, expect, it, vi } from "vitest";

import { ExpectedError, isReportable } from "./expected-error";
import {
	createErrorAdapter,
	isServerErrorCopy,
	ServerError,
} from "./server-error";

describe("errors crossing from server to browser", () => {
	it("reports the original on the way out and sends only the message", () => {
		const report = vi.fn<(error: Error) => void>();
		const adapter = createErrorAdapter(report);
		const original = new TypeError("D1 went away");

		expect(adapter.test(original)).toBeTruthy();
		const sent = adapter.toSerializable(original);

		expect(report).toHaveBeenCalledWith(original);
		expect(sent).toStrictEqual({ message: "D1 went away" });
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
		expect(adapter.test({ message: "not an error" })).toBeFalsy();
		expect(adapter.test("boom")).toBeFalsy();
	});
});

const exception = (type: string) => ({
	event: "$exception",
	properties: { $exception_list: [{ type, value: "boom" }] },
});

describe(isServerErrorCopy, () => {
	it("matches the browser's copy of a server error", () => {
		expect(isServerErrorCopy(exception("ServerError"))).toBeTruthy();
	});

	it("keeps errors the browser threw itself", () => {
		expect(isServerErrorCopy(exception("TypeError"))).toBeFalsy();
		expect(isServerErrorCopy(exception("Error"))).toBeFalsy();
	});

	it("keeps other events and malformed exceptions", () => {
		expect(
			isServerErrorCopy({ event: "$pageview", properties: {} })
		).toBeFalsy();
		expect(isServerErrorCopy({ event: "$exception" })).toBeFalsy();
	});
});

describe(isReportable, () => {
	it("reports unexpected errors", () => {
		expect(isReportable(new Error("boom"))).toBeTruthy();
		expect(isReportable(new TypeError("boom"))).toBeTruthy();
	});

	it("skips expected errors and thrown values that are not errors", () => {
		expect(isReportable(new ExpectedError("Unauthorized"))).toBeFalsy();
		expect(isReportable(new Response(null, { status: 302 }))).toBeFalsy();
		expect(isReportable("boom")).toBeFalsy();
	});
});
