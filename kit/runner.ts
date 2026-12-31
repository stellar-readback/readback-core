// Conformance test kit runner for SEP "Contract Display Descriptors".
// Runs public test cases (tests/fixtures/public-cases) against any ReaderAdapter and reports
// pass, fail, and not_supported for each case.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { xdr } from "@stellar/stellar-sdk";
import type { ContractInfo, InvocationView, ReasonCode, ReadContext, TokenMetadata } from "../src/index.ts";
import { type Json, PUBLIC, val } from "../tests/helpers/build.ts";
import { preimageOf } from "../tests/helpers/public-cases.ts";

export type CaseStatus = "pass" | "fail" | "not_supported";

export interface NormalizedLine {
  label: string;
  value: string;
  unverified?: boolean;
}

export interface NormalizedDisplay {
  contract: string;
  functionName: string;
  described: boolean;
  raw: { label: string; value: string }[];
  intent?: string;
  omitted?: number;
  assetLabel?: string;
  fields?: NormalizedLine[];
  reason?: ReasonCode;
}

export interface NormalizedAuthNode {
  node: NormalizedDisplay;
  children: NormalizedAuthNode[];
}

export interface NormalizedAuthEntry {
  credentials: string;
  authorizer: string | null;
  expirationLedger: number | null;
  addressNotSigned: boolean;
  root: NormalizedAuthNode;
}

export interface NormalizedOperation {
  invocation: NormalizedDisplay;
  auth: NormalizedAuthEntry[];
}

export type AdapterAnswer<T> = { supported: true; value: T } | { supported: false; reason?: string };

/**
 * Interface that any descriptor reader implements to run the conformance suite.
 * Omit a method (or return `{ supported: false }`) when a reader does not cover that input kind.
 */
export interface ReaderAdapter {
  name: string;
  readTransaction?: (envelopeXdr: string, ctx: ReadContext) => Promise<AdapterAnswer<NormalizedOperation[]>>;
  readInvocation?: (
    call: { contract: string; functionName: string; args: xdr.ScVal[] },
    ctx: ReadContext,
  ) => Promise<AdapterAnswer<NormalizedDisplay>>;
  readAuthPreimage?: (preimageXdr: string, ctx: ReadContext) => Promise<AdapterAnswer<NormalizedAuthEntry>>;
}

export interface CaseDifference {
  subject: string;
  expected: unknown;
  actual: unknown;
}

export interface CaseResult {
  name: string;
  status: CaseStatus;
  checks: number;
  differences: CaseDifference[];
  note?: string;
}

export interface ConformanceReport {
  reader: string;
  casesDir: string;
  total: number;
  pass: number;
  fail: number;
  notSupported: number;
  cases: CaseResult[];
}

interface FixtureDisplay {
  contract: string;
  function: string;
  described: boolean;
  raw: { label: string; value: string }[];
  asset?: string;
  intent?: string;
  fields?: { label: string; value: string }[];
  omitted?: number;
  not_described?: string;
}
interface FixtureTree { display: FixtureDisplay; sub_invocations?: FixtureTree[] }
interface FixtureEntry {
  credentials: { kind: string; address?: string; note?: string; signature_expiration_ledger?: number };
  tree: FixtureTree;
}
interface FixtureContract { kind: "wasm" | "stellar_asset"; wasm_hash?: string; asset?: string }
interface FixtureToken {
  decimals: number | null;
  symbol: string | null;
  source?: "curated" | "contract";
  second_source_decimals?: number;
}
interface FixtureCase {
  transaction?: string;
  invocation?: { contract_address: string; function_name: string; args: Json[] };
  auth?: Json[];
  contracts?: Record<string, FixtureContract>;
  tokens?: Record<string, FixtureToken>;
  descriptors: string[];
  expected: {
    operations: { invocation: FixtureDisplay; auth?: FixtureEntry[] }[];
    standalone_auth?: FixtureEntry[];
    documents_ignored?: string[];
  };
}

const ISSUED = / ([A-Za-z0-9]{1,12}) \((G[A-Z2-7]{55})\)$/;
const KINDS: Record<string, string> = {
  source_account: "source_account",
  "address (legacy)": "address",
  address_v2: "address_v2",
};

function normalizeFixtureLine({ label, value }: { label: string; value: string }): NormalizedLine {
  return {
    label,
    value: value.replace(/ \(unverified\)$/, "").replace(ISSUED, " $1:$2"),
    unverified: value.endsWith(" (unverified)"),
  };
}

function normalizeFixtureAsset(asset: string): string {
  return asset === "XLM (native asset)" ? "XLM" : asset.replace(/^(\S+) \(issuer (G[A-Z2-7]{55})\)$/, "$1:$2");
}

function reasonCodeOf(sentence: string, ignored: boolean): ReasonCode {
  const table: [RegExp, ReasonCode][] = [
    [/^legacy preimage /, "legacy_preimage"],
    [/^legacy credentials and the entry's root node is not described$/, "legacy_root_not_described"],
    [/^the address at the auth path \(\w+\) is not the entry's authorizer$/, "not_authorizer"],
    [/^no descriptor for this Wasm$/, ignored ? "invalid_descriptor" : "no_descriptor"],
    [/^descriptor invalid: /, "invalid_descriptor"],
    [/^no asset the wallet holds hashes to this contract ID$/, "asset_mismatch"],
    [/^argument check failed: .* has no entry$/, "enum_unlisted"],
    [/^argument check failed: .* has no RFC 3339 form /, "bad_timestamp"],
    [/^argument check failed: the symbol of /, "bad_symbol"],
    [/^argument check failed: two sources give /, "decimals_disagree"],
    [/^argument check failed: a tuple of /, "argument_mismatch"],
  ];
  const found = table.find(([pattern]) => pattern.test(sentence));
  if (!found) throw new Error(`No reason code mapping for: ${sentence}`);
  return found[1];
}

function expectedDisplay(display: FixtureDisplay, ignored: boolean): NormalizedDisplay {
  const common = {
    contract: display.contract,
    functionName: display.function,
    described: display.described,
    raw: display.raw.map(({ label, value }) => ({ label, value })),
  };
  if (!display.described) return { ...common, reason: reasonCodeOf(display.not_described ?? "", ignored) };
  return {
    ...common,
    intent: display.intent,
    omitted: display.omitted ?? 0,
    fields: (display.fields ?? []).map(normalizeFixtureLine),
    ...(display.asset === undefined ? {} : { assetLabel: normalizeFixtureAsset(display.asset) }),
  };
}

function expectedTree(tree: FixtureTree, ignored: boolean): NormalizedAuthNode {
  return {
    node: expectedDisplay(tree.display, ignored),
    children: (tree.sub_invocations ?? []).map((child) => expectedTree(child, ignored)),
  };
}

function expectedEntry({ credentials, tree }: FixtureEntry, ignored: boolean, alone: boolean): NormalizedAuthEntry {
  const legacyAlone = alone && credentials.kind === "address (legacy)";
  return {
    credentials: legacyAlone ? "legacy_preimage" : (KINDS[credentials.kind] ?? credentials.kind),
    authorizer: legacyAlone ? null : (credentials.address ?? null),
    expirationLedger: credentials.signature_expiration_ledger ?? null,
    addressNotSigned: credentials.note === "the signature does not cover this address",
    root: expectedTree(tree, ignored),
  };
}

/** Converts a Readback `InvocationView` into the normalized form used by the conformance runner. */
export function normalizeInvocationView(view: InvocationView): NormalizedDisplay {
  const common = {
    contract: view.contract,
    functionName: view.functionName,
    described: view.described,
    raw: view.raw.map(({ label, value }) => ({ label, value })),
  };
  if (!view.described) return { ...common, reason: view.reason };
  return {
    ...common,
    intent: view.intent,
    omitted: view.omitted,
    fields: view.fields.map(({ label, value, unverified = false }) => ({ label, value, unverified })),
    ...(view.assetLabel === undefined ? {} : { assetLabel: view.assetLabel }),
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

const equalValue = (a: unknown, b: unknown): boolean => stableJson(a) === stableJson(b);

export const DEFAULT_CASES_DIR = fileURLToPath(new URL("../tests/fixtures/public-cases", import.meta.url));

/** Runs every conformance case in `casesDir` against `adapter`. */
export async function runConformance(adapter: ReaderAdapter, casesDir = DEFAULT_CASES_DIR): Promise<ConformanceReport> {
  const dir = resolve(casesDir);
  const readText = (rel: string): string => readFileSync(resolve(dir, rel), "utf8");
  const readJson = <T>(rel: string): T => JSON.parse(readText(rel)) as T;

  const realContracts = readJson<Record<string, FixtureContract>>("real/contracts.json");
  const realTokens = readJson<Record<string, FixtureToken>>("real/tokens.json");
  const craftedSpecs = new Set(readdirSync(resolve(dir, "specs")));

  const specOf = (hash: string): xdr.ScSpecEntry[] => {
    if (craftedSpecs.has(`${hash}.json`)) {
      return readJson<{ entries: Json[] }>(`specs/${hash}.json`).entries.map((e) => xdr.ScSpecEntry.fromJson(e) as xdr.ScSpecEntry);
    }
    return xdr.decodeStream(
      xdr.ScSpecEntry,
      readJson<{ contractspecv0: string }>(`real/specs/${hash}.json`).contractspecv0,
      "base64",
    ) as xdr.ScSpecEntry[];
  };

  const contextOf = (fixture: FixtureCase): ReadContext => {
    const contracts = new Map(Object.entries({ ...realContracts, ...fixture.contracts }));
    const tokens = new Map(Object.entries({ ...realTokens, ...fixture.tokens }));
    return {
      networkPassphrase: PUBLIC,
      resolver: {
        contract: async (id): Promise<ContractInfo> => {
          const found = contracts.get(id);
          if (found?.kind === "stellar_asset") return { kind: "stellar_asset", asset: found.asset ?? "" };
          if (found?.wasm_hash) return { kind: "wasm", wasmHash: found.wasm_hash, spec: specOf(found.wasm_hash) };
          return { kind: "unresolved", reason: "contract_unresolved" };
        },
        token: async (id): Promise<TokenMetadata[]> => {
          const found = tokens.get(id);
          if (!found) return [];
          const { decimals, symbol, source = "contract", second_source_decimals: second } = found;
          return [
            { decimals, symbol, source },
            ...(second === undefined ? [] : [{ decimals: second, symbol: null, source: "contract" as const }]),
          ];
        },
      },
      descriptors: {
        find: async (hash) => fixture.descriptors.map(readText).find((doc) => doc.includes(hash)) ?? null,
      },
    };
  };

  const names = readdirSync(resolve(dir, "cases"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();

  if (names.length === 0) throw new Error(`No cases in ${dir}`);

  const cases: CaseResult[] = [];

  for (const name of names) {
    const fixture = readJson<FixtureCase>(`cases/${name}.json`);
    const ignored = (fixture.expected.documents_ignored ?? []).length > 0;
    const ctx = contextOf(fixture);
    const differences: CaseDifference[] = [];
    let checks = 0;
    let unsupportedNote: string | undefined;

    try {
      if (fixture.transaction !== undefined) {
        if (!adapter.readTransaction) {
          unsupportedNote = "Reader does not implement readTransaction.";
        } else {
          const envelope = readJson<{ envelope_xdr: string }>(fixture.transaction).envelope_xdr;
          const answer = await adapter.readTransaction(envelope, ctx);
          if (!answer.supported) {
            unsupportedNote = answer.reason ?? "Transaction input not supported.";
          } else {
            const expectedOps: NormalizedOperation[] = fixture.expected.operations.map((op) => ({
              invocation: expectedDisplay(op.invocation, ignored),
              auth: (op.auth ?? []).map((entry) => expectedEntry(entry, ignored, false)),
            }));
            checks += expectedOps.length;
            if (!equalValue(answer.value, expectedOps)) {
              differences.push({ subject: "transaction.operations", expected: expectedOps, actual: answer.value });
            }
          }
        }
      }

      if (fixture.invocation !== undefined && unsupportedNote === undefined) {
        if (!adapter.readInvocation) {
          unsupportedNote = "Reader does not implement readInvocation.";
        } else {
          const { contract_address: contract, function_name: functionName, args } = fixture.invocation;
          const answer = await adapter.readInvocation({ contract, functionName, args: args.map(val) }, ctx);
          if (!answer.supported) {
            unsupportedNote = answer.reason ?? "Direct invocation not supported.";
          } else {
            const expectedInv = expectedDisplay((fixture.expected.operations[0] as { invocation: FixtureDisplay }).invocation, ignored);
            checks += 1;
            if (!equalValue(answer.value, expectedInv)) {
              differences.push({ subject: "invocation", expected: expectedInv, actual: answer.value });
            }
          }
        }
      }

      if ((fixture.auth ?? []).length > 0 && unsupportedNote === undefined) {
        if (!adapter.readAuthPreimage) {
          unsupportedNote = "Reader does not implement readAuthPreimage.";
        } else {
          for (const [index, expected] of (fixture.expected.standalone_auth ?? []).entries()) {
            const preimage = preimageOf(fixture.auth?.[index] ?? null);
            const answer = await adapter.readAuthPreimage(preimage, ctx);
            if (!answer.supported) {
              unsupportedNote = answer.reason ?? "Standalone auth preimage not supported.";
              break;
            }
            const want = expectedEntry(expected, ignored, true);
            checks += 1;
            if (!equalValue(answer.value, want)) {
              differences.push({ subject: `standalone_auth[${index}]`, expected: want, actual: answer.value });
            }
          }
        }
      }
    } catch (error) {
      differences.push({
        subject: "exception",
        expected: "no error",
        actual: error instanceof Error ? error.message : String(error),
      });
    }

    if (checks === 0 && unsupportedNote === undefined && differences.length === 0) {
      differences.push({ subject: "case", expected: "at least one input to compare", actual: "nothing was compared" });
    }
    const status: CaseStatus = differences.length > 0 ? "fail" : unsupportedNote !== undefined ? "not_supported" : "pass";
    cases.push({ name, status, checks, differences, ...(unsupportedNote === undefined ? {} : { note: unsupportedNote }) });
  }

  return {
    reader: adapter.name,
    casesDir: dir,
    total: cases.length,
    pass: cases.filter((c) => c.status === "pass").length,
    fail: cases.filter((c) => c.status === "fail").length,
    notSupported: cases.filter((c) => c.status === "not_supported").length,
    cases,
  };
}

/** Formats a conformance report as plain text for terminal output. */
export function formatConformanceReport(report: ConformanceReport): string {
  const lines = [
    `Reader: ${report.reader}`,
    `Cases:  ${report.total} (${report.pass} pass, ${report.fail} fail, ${report.notSupported} not supported)`,
    "",
  ];
  for (const item of report.cases) {
    const tag = item.status === "pass" ? "PASS" : item.status === "fail" ? "FAIL" : "SKIP";
    lines.push(`${tag.padEnd(4)}  ${item.name}${item.note ? ` (${item.note})` : ""}`);
    for (const diff of item.differences) {
      lines.push(`      ${diff.subject}:`);
      lines.push(`        expected: ${stableJson(diff.expected)}`);
      lines.push(`        actual:   ${stableJson(diff.actual)}`);
    }
  }
  return lines.join("\n");
}
