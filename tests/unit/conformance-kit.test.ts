// Tests the reusable conformance test kit.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { readbackAdapter } from "../../kit/readback-adapter.ts";
import { DEFAULT_CASES_DIR, formatConformanceReport, type ReaderAdapter, runConformance } from "../../kit/runner.ts";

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

  it("does not pass when nothing was compared", async () => {
    const dir = mkdtempSync(join(tmpdir(), "readback kit "));
    onTestFinished(() => { rmSync(dir, { recursive: true, force: true }); });
    cpSync(DEFAULT_CASES_DIR, dir, { recursive: true });
    rmSync(join(dir, "cases"), { recursive: true });
    mkdirSync(join(dir, "cases"));
    await expect(runConformance(readbackAdapter, dir)).rejects.toThrow("No cases");

    writeFileSync(join(dir, "cases", "empty.json"), JSON.stringify({ descriptors: [], expected: { operations: [] } }));
    const report = await runConformance(readbackAdapter, dir);
    expect(report).toMatchObject({ total: 1, pass: 0, fail: 1 });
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
