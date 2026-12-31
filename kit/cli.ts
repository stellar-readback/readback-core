#!/usr/bin/env node
// Runs the SEP "Contract Display Descriptors" conformance suite against Readback or another adapter.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { readbackAdapter } from "./readback-adapter.ts";
import { DEFAULT_CASES_DIR, formatConformanceReport, type ReaderAdapter, runConformance } from "./runner.ts";

const { values } = parseArgs({
  options: {
    adapter: { type: "string" },
    cases: { type: "string" },
    json: { type: "boolean", default: false },
  },
});

async function loadAdapter(path: string | undefined): Promise<ReaderAdapter> {
  if (path === undefined) return readbackAdapter;
  const loaded = await import(pathToFileURL(resolve(path)).href) as { default?: ReaderAdapter; adapter?: ReaderAdapter };
  const candidate = loaded.default ?? loaded.adapter;
  if (!candidate || typeof candidate.name !== "string") {
    throw new Error(`Adapter module must export a default ReaderAdapter object: ${path}`);
  }
  return candidate;
}

const adapter = await loadAdapter(values.adapter);
const report = await runConformance(adapter, values.cases ?? DEFAULT_CASES_DIR);

if (values.json) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  process.stdout.write(`${formatConformanceReport(report)}\n`);
}
process.exitCode = report.fail === 0 ? 0 : 1;
