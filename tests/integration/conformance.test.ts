// The public test cases (tests/fixtures/NOTICE.md) against readback-core.
//
// Differences in form that this file converts. No other difference is permitted.
// 1. SPEC section 4 writes an issued asset as `USDC:G…`. The cases write `USDC (G…)` in an amount, and
//    `USDC (issuer G…)` or `XLM (native asset)` for the asset of a contract.
// 2. The cases write the reason as a sentence. Readback gives a code: see `reasonCode`.
// 3. The cases write `(unverified)` in the value. Readback has the flag `unverified`.
import { readdirSync } from "node:fs";
import { Address, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  type AuthEntryView, type AuthNodeView, type ContractInfo, type InvocationView, readAuthPreimage, type ReadContext, readInvocation,
  readTransaction, type ReasonCode, type TokenMetadata,
} from "../../src/index.ts";
import { type Json, PUBLIC, val } from "../helpers/build.ts";
import { preimageOf, readCase as read, caseText as text } from "../helpers/public-cases.ts";


interface Display {
  contract: string; function: string; described: boolean; raw: { label: string; value: string }[]; asset?: string;
  intent?: string; fields?: { label: string; value: string }[]; omitted?: number; not_described?: string;
}
interface Tree { display: Display; sub_invocations?: Tree[] }
interface Entry { credentials: { kind: string; address?: string; note?: string; signature_expiration_ledger?: number }; tree: Tree }
interface CaseContract { kind: "wasm" | "stellar_asset"; wasm_hash?: string; asset?: string }
interface CaseToken { decimals: number | null; symbol: string | null; source?: "curated" | "contract"; second_source_decimals?: number }
interface Case {
  transaction?: string; invocation?: { contract_address: string; function_name: string; args: Json[] }; auth?: Json[];
  contracts?: Record<string, CaseContract>; tokens?: Record<string, CaseToken>; descriptors: string[];
  expected: { operations: { invocation: Display; auth?: Entry[] }[]; standalone_auth?: Entry[]; documents_ignored?: string[] };
}

const REAL_CONTRACTS = read<Record<string, CaseContract>>("real/contracts.json");
const REAL_TOKENS = read<Record<string, CaseToken>>("real/tokens.json");
const CRAFTED = new Set(readdirSync(new URL("../fixtures/public-cases/specs", import.meta.url)));

function specOf(hash: string): xdr.ScSpecEntry[] {
  if (CRAFTED.has(`${hash}.json`)) {
    return read<{ entries: Json[] }>(`specs/${hash}.json`).entries.map((entry) => xdr.ScSpecEntry.fromJson(entry) as xdr.ScSpecEntry);
  }
  return xdr.decodeStream(xdr.ScSpecEntry, read<{ contractspecv0: string }>(`real/specs/${hash}.json`).contractspecv0, "base64") as xdr.ScSpecEntry[];
}

function contextOf(test: Case): ReadContext {
  const contracts = new Map(Object.entries({ ...REAL_CONTRACTS, ...test.contracts }));
  const tokens = new Map(Object.entries({ ...REAL_TOKENS, ...test.tokens }));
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
        return [{ decimals, symbol, source }, ...(second === undefined ? [] : [{ decimals: second, symbol: null, source: "contract" as const }])];
      },
    },
    descriptors: {
      find: async (hash) => test.descriptors.map(text).find((document) => document.includes(hash)) ?? null,
    },
  };
}

const ISSUED = / ([A-Za-z0-9]{1,12}) \((G[A-Z2-7]{55})\)$/;
const line = ({ label, value }: { label: string; value: string }) => ({
  label, value: value.replace(/ \(unverified\)$/, "").replace(ISSUED, " $1:$2"), unverified: value.endsWith(" (unverified)"),
});
const assetOf = (asset: string): string => (asset === "XLM (native asset)" ? "XLM" : asset.replace(/^(\S+) \(issuer (G[A-Z2-7]{55})\)$/, "$1:$2"));

function reasonCode(sentence: string, ignored: boolean): ReasonCode {
  const table: [RegExp, ReasonCode][] = [
    [/^legacy preimage /, "legacy_preimage"],
    [/^legacy credentials and the entry's root node is not described$/, "legacy_root_not_described"],
    [/^the address at the auth path \(\w+\) is not the entry's authorizer$/, "not_authorizer"],
    // SPEC section 4: a document that exists but is not valid is `invalid_descriptor`. The cases ignore it before they look.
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
  if (!found) throw new Error(`no code for the reason: ${sentence}`);
  return found[1];
}

function expectedDisplay(display: Display, ignored: boolean): object {
  const { contract, described, raw } = display;
  const common = { contract, functionName: display.function, described, raw: raw.map(({ label, value }) => ({ label, value })) };
  if (!described) return { ...common, reason: reasonCode(display.not_described ?? "", ignored) };
  return {
    ...common, intent: display.intent, omitted: display.omitted ?? 0, fields: (display.fields ?? []).map(line),
    assetLabel: display.asset === undefined ? undefined : assetOf(display.asset),
  };
}

function actualDisplay(view: InvocationView | undefined): object {
  if (!view) throw new Error("the operation has no invocation");
  const { contract, functionName, described } = view;
  const common = { contract, functionName, described, raw: view.raw.map(({ label, value }) => ({ label, value })) };
  if (!view.described) return { ...common, reason: view.reason };
  return {
    ...common, intent: view.intent, omitted: view.omitted, assetLabel: view.assetLabel,
    fields: view.fields.map(({ label, value, unverified = false }) => ({ label, value, unverified })),
  };
}

const expectedTree = (tree: Tree, ignored: boolean): object =>
  ({ node: expectedDisplay(tree.display, ignored), children: (tree.sub_invocations ?? []).map((child) => expectedTree(child, ignored)) });
const actualTree = ({ invocation, children }: AuthNodeView): object => {
  if ("kind" in invocation) throw new Error("the cases have no contract creation");
  return { node: actualDisplay(invocation), children: children.map(actualTree) };
};

const KINDS: Record<string, AuthEntryView["credentials"]> = { source_account: "source_account", "address (legacy)": "address", address_v2: "address_v2" };
function expectedEntry({ credentials, tree }: Entry, ignored: boolean, alone: boolean): object {
  const legacyAlone = alone && credentials.kind === "address (legacy)";
  return {
    credentials: legacyAlone ? "legacy_preimage" : KINDS[credentials.kind],
    // The case also prints the address of a legacy entry. The legacy preimage does not contain it (SEP 5.2), so Readback cannot know it.
    authorizer: legacyAlone ? null : credentials.address,
    expirationLedger: credentials.signature_expiration_ledger ?? null,
    addressNotSigned: credentials.note === "the signature does not cover this address",
    root: expectedTree(tree, ignored),
  };
}
const actualEntry = (view: AuthEntryView): object => ({ ...view, root: actualTree(view.root) });

const names = readdirSync(new URL("../fixtures/public-cases/cases", import.meta.url)).map((file) => file.replace(/\.json$/, "")).sort();

it("there are 23 cases", () => {
  expect(names).toHaveLength(23);
});

describe.each(names)("%s", (name) => {
  const test = read<Case>(`cases/${name}.json`);
  const ignored = (test.expected.documents_ignored ?? []).length > 0;

  it("gives the recorded outcome", async () => {
    const ctx = contextOf(test);
    let compared = 0;
    if (test.transaction !== undefined) {
      const view = await readTransaction(read<{ envelope_xdr: string }>(test.transaction).envelope_xdr, ctx);
      expect(view.operations).toHaveLength(test.expected.operations.length);
      for (const [index, expected] of test.expected.operations.entries()) {
        const operation = view.operations[index];
        expect(actualDisplay(operation?.invocation)).toEqual(expectedDisplay(expected.invocation, ignored));
        expect(operation?.auth.map(actualEntry)).toEqual((expected.auth ?? []).map((entry) => expectedEntry(entry, ignored, false)));
        compared++;
      }
    }
    if (test.invocation) {
      const { contract_address: contract, function_name: functionName, args } = test.invocation;
      expect(new Address(contract).toString()).toBe(contract);
      expect(test.expected.operations).toHaveLength(1);
      const view = await readInvocation({ contract, functionName, args: args.map(val) }, ctx);
      expect(actualDisplay(view)).toEqual(expectedDisplay((test.expected.operations[0] as { invocation: Display }).invocation, ignored));
      compared++;
    }
    const alone = test.auth ?? [];
    expect(alone).toHaveLength(test.expected.standalone_auth?.length ?? 0);
    for (const [index, expected] of (test.expected.standalone_auth ?? []).entries()) {
      const view = await readAuthPreimage(preimageOf(alone[index] ?? null), ctx);
      expect(actualEntry(view)).toEqual(expectedEntry(expected, ignored, true));
      compared++;
    }
    expect(compared).toBeGreaterThan(0);
  });
});
