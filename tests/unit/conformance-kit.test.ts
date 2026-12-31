// Tests the reusable conformance test kit (local issue 2).
import { describe, expect, it } from "vitest";
import { readbackAdapter } from "../../kit/readback-adapter.ts";
import { formatConformanceReport, type ReaderAdapter, runConformance } from "../../kit/runner.ts";

describe("conformance test kit", () => {
  it("passes all 23 public cases for Readback", async () => {
    const report = await runConformance(readbackAdapter);
    expect(report.reader).toBe("stellar-readback");
    expect(report.total).toBe(23);
    expect(report.pass).toBe(23);
    expect(report.fail).toBe(0);
    expect(report.notSupported).toBe(0);

    const text = formatConformanceReport(report);
    expect(text).toContain("Reader: stellar-readback");
    expect(text).toContain("23 (23 pass, 0 fail, 0 not supported)");
  });

  it("fails cleanly on a reader with a planted error", async () => {
    const buggyAdapter: ReaderAdapter = {
      name: "planted-bug-reader",
      async readTransaction(envelopeXdr, ctx) {
        if (!readbackAdapter.readTransaction) return { supported: false };
        const answer = await readbackAdapter.readTransaction(envelopeXdr, ctx);
        if (!answer.supported) return answer;
        return {
          supported: true,
          value: answer.value.map((op) => ({
            ...op,
            invocation: op.invocation.described
              ? { ...op.invocation, intent: "WRONG INTENT" }
              : op.invocation,
          })),
        };
      },
      readInvocation: readbackAdapter.readInvocation,
      readAuthPreimage: readbackAdapter.readAuthPreimage,
    };

    const report = await runConformance(buggyAdapter);
    expect(report.total).toBe(23);
    expect(report.fail).toBeGreaterThan(0);
    const failed = report.cases.find((c) => c.status === "fail");
    expect(failed?.differences.length).toBeGreaterThan(0);
    expect(formatConformanceReport(report)).toContain("FAIL");
    expect(formatConformanceReport(report)).toContain("WRONG INTENT");
  });

  it("reports not_supported when a reader omits an input kind", async () => {
    const partialAdapter: ReaderAdapter = {
      name: "transactions-only-reader",
      readTransaction: readbackAdapter.readTransaction,
      // readInvocation and readAuthPreimage intentionally omitted
    };

    const report = await runConformance(partialAdapter);
    expect(report.total).toBe(23);
    expect(report.fail).toBe(0);
    expect(report.pass).toBeGreaterThan(0);
    expect(report.notSupported).toBeGreaterThan(0);
    expect(report.pass + report.notSupported).toBe(23);
    expect(formatConformanceReport(report)).toContain("SKIP");
  });
});
