// SEP 4.1 and PRD R12, S6 (createRpcResolver)
import { readFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en, readInvocation, readTransaction } from "../../src/index.ts";
import { createRpcResolver, fetchLatestLedger, fetchNetworkPassphrase, fetchWasm } from "../../src/rpc.ts";
import { sendToken } from "../helpers/app.ts";
import {
  addr, ALICE, APP, APP_HASH, authEntry, BOB, contract, credentials, document, envelope, fnSpec, i128,
  invocationJson, invokeOp, type Json, PUBLIC, sha256, TESTNET, TOKEN, USDC, USDC_ISSUER, USDC_SAC, val, XLM_SAC,
} from "../helpers/build.ts";
import { expectRaw, expectReadbackError } from "../helpers/expect.ts";
import { FakeRpc, RPC_URL, wasmWithSpec } from "../helpers/fake-rpc.ts";

const WASM = wasmWithSpec([fnSpec("hello", [["to", "address"]])]);
const OWNER = contract(60);
let rpc: FakeRpc;

beforeEach(() => { rpc = new FakeRpc().install(); });
afterEach(() => { vi.unstubAllGlobals(); });

const resolver = (more: Partial<Parameters<typeof createRpcResolver>[0]> = {}) =>
  createRpcResolver({ rpcUrl: RPC_URL, networkPassphrase: PUBLIC, ...more });

describe("a contract with its own Wasm", () => {
  it("gives the hash and the interface", async () => {
    const hash = rpc.code(WASM);
    const info = await resolver().contract(rpc.instance(APP, { wasm: hash }) && APP);
    expect(info).toMatchObject({ kind: "wasm", wasmHash: hash });
    if (info.kind !== "wasm") throw new Error("not wasm");
    expect(info.spec?.map((entry) => entry.toXdr("hex"))).toEqual([fnSpec("hello", [["to", "address"]]).toXdr("hex")]);
  });

  it("a Wasm with no interface gives null", async () => {
    rpc.instance(APP, { wasm: rpc.code(wasmWithSpec([], 0)) });
    expect(await resolver().contract(APP)).toMatchObject({ kind: "wasm", spec: null });
  });

  it("a Wasm with a damaged interface gives null", async () => {
    const damaged = wasmWithSpec([fnSpec("hello", [["to", "address"]])]);
    damaged[damaged.length - 1] = 0xff;
    rpc.instance(APP, { wasm: rpc.code(damaged) });
    expect(await resolver().contract(APP)).toMatchObject({ kind: "wasm", spec: null });
  });

  it("no instance is contract_unresolved", async () => {
    expect(await resolver().contract(APP)).toEqual({ kind: "unresolved", reason: "contract_unresolved" });
  });

  it("downloads one Wasm one time for two contracts", async () => {
    const hash = rpc.code(WASM);
    rpc.instance(APP, { wasm: hash }).instance(TOKEN, { wasm: hash });
    const one = resolver();
    await one.contract(APP);
    const before = rpc.requests.length;
    expect(await one.contract(TOKEN)).toMatchObject({ kind: "wasm", wasmHash: hash });
    expect(rpc.requests.length - before).toBe(1); // the instance only
  });
});

describe("a Stellar Asset Contract", () => {
  const metadata = (name: string): Json => [{ key: { symbol: "METADATA" }, val: { map: [
    { key: { symbol: "decimal" }, val: { u32: 7 } }, { key: { symbol: "name" }, val: { string: name } },
    { key: { symbol: "symbol" }, val: { string: name.split(":")[0] ?? "" } },
  ] } }];

  it("gives the asset", async () => {
    rpc.instance(XLM_SAC, "stellar_asset", 100, metadata("native"));
    rpc.instance(USDC_SAC, "stellar_asset", 100, metadata(`USDC:${USDC_ISSUER}`));
    expect(await resolver().contract(XLM_SAC)).toEqual({ kind: "stellar_asset", asset: "native" });
    expect(await resolver().contract(USDC_SAC)).toEqual({ kind: "stellar_asset", asset: USDC });
  });
});

describe("an external executable (CAP-85)", () => {
  const reference = { external_ref: { executable_owner: OWNER, tag: "v1" } };

  it("follows the tag to the Wasm hash", async () => {
    const hash = rpc.code(WASM);
    rpc.instance(APP, reference).tag(OWNER, "v1", { bytes: hash });
    expect(await resolver().contract(APP)).toMatchObject({ kind: "wasm", wasmHash: hash });
  });

  it("no tag entry is contract_unresolved", async () => {
    rpc.instance(APP, reference);
    expect(await resolver().contract(APP)).toEqual({ kind: "unresolved", reason: "contract_unresolved" });
  });

  it.each([["31 bytes", { bytes: "ab".repeat(31) }], ["33 bytes", { bytes: "ab".repeat(33) }], ["text", { string: APP_HASH }]])(
    "a tag value of %s is contract_unresolved", async (_name, value) => {
      rpc.instance(APP, reference).tag(OWNER, "v1", value);
      expect(await resolver().contract(APP)).toEqual({ kind: "unresolved", reason: "contract_unresolved" });
    },
  );

  it("a tag that changed after the transaction is state_changed_since", async () => {
    rpc.instance(APP, reference, 100).tag(OWNER, "v1", { bytes: rpc.code(WASM) }, 501);
    expect(await resolver({ asOfLedger: 500 }).contract(APP)).toEqual({ kind: "unresolved", reason: "state_changed_since" });
  });
});

describe("a transaction that was executed (PRD R12)", () => {
  it.each([[499, "wasm"], [500, "wasm"], [501, "unresolved"]])("instance changed at ledger %d, transaction at 500: %s", async (ledger, kind) => {
    rpc.instance(APP, { wasm: rpc.code(WASM) }, ledger);
    const info = await resolver({ asOfLedger: 500 }).contract(APP);
    expect(info.kind).toBe(kind);
    if (info.kind === "unresolved") expect(info.reason).toBe("state_changed_since");
  });

  it("with no ledger, the current state is used", async () => {
    rpc.instance(APP, { wasm: rpc.code(WASM) }, 999_999);
    expect((await resolver().contract(APP)).kind).toBe("wasm");
  });
});

describe("token metadata", () => {
  it("from the contract has the source contract", async () => {
    rpc.instance(TOKEN, { wasm: rpc.code(WASM) });
    rpc.results["decimals"] = { u32: 6 };
    rpc.results["symbol"] = { string: "POOL" };
    expect(await resolver().token(TOKEN)).toEqual([{ decimals: 6, symbol: "POOL", source: "contract" }]);
  });

  it("a contract with no token functions gives no decimals", async () => {
    rpc.instance(TOKEN, { wasm: rpc.code(WASM) });
    for (const item of await resolver().token(TOKEN)) expect(item).toMatchObject({ decimals: null, symbol: null });
  });

  it("a symbol that is not UTF-8 is refused in a call (SEP 3.1)", async () => {
    rpc.instance(TOKEN, { wasm: rpc.code(WASM) });
    rpc.results["decimals"] = { u32: 7 };
    rpc.results["symbol"] = { string: "US\\xffDC" }; // SEP-51 escape for the byte 0xff
    const tokens = await resolver().token(TOKEN);
    expectRaw(await sendToken(tokens), "bad_symbol", ["Send tokens"]);
  });

  it("a curated token is given with its source", async () => {
    rpc.instance(TOKEN, { wasm: rpc.code(WASM) });
    const curatedTokens = [{ contract: TOKEN, symbol: "POOL", decimals: 7 }];
    expect(await resolver({ curatedTokens }).token(TOKEN)).toContainEqual({ decimals: 7, symbol: "POOL", source: "curated" });
  });
});

it("sends only contract IDs and ledger keys (PRD S6)", async () => {
  rpc.instance(TOKEN, { wasm: rpc.code(WASM) });
  rpc.results["decimals"] = { u32: 7 };
  rpc.results["symbol"] = { string: "POOL" };
  const args = [val(addr(ALICE)), val(addr(BOB)), val(i128(987654321))];
  const context = { networkPassphrase: PUBLIC, resolver: resolver(), descriptors: { find: () => Promise.resolve(null) } };
  await readInvocation({ contract: TOKEN, functionName: "transfer", args }, context);
  await context.resolver.token(TOKEN);
  expect(rpc.requests.length).toBeGreaterThan(0);
  const sent = rpc.requests.map(({ params }) => {
    const { keys = [], transaction } = params as { keys?: string[]; transaction?: string };
    return [...keys, transaction ?? ""].map((text) => Buffer.from(text, "base64").toString("hex")).join(" ");
  }).join(" ");
  for (const secret of ["01".repeat(32), "02".repeat(32), (987654321).toString(16)]) expect(sent).not.toContain(secret);
});

describe("Wasm hash verification (CORE-11)", () => {
  it("fetchWasm returns the bytes when the hash matches", async () => {
    const hash = rpc.code(WASM);
    expect(await fetchWasm({ rpcUrl: RPC_URL }, hash)).toEqual(WASM);
  });

  it("fetchWasm throws rpc_error when the returned Wasm hash does not match the requested hash", async () => {
    rpc.code(WASM, APP_HASH);
    const error = await expectReadbackError(fetchWasm({ rpcUrl: RPC_URL }, APP_HASH));
    expect(error.code).toBe("rpc_error");
  });

  it("resolver rejects with rpc_error when the server returns Wasm with a different hash", async () => {
    rpc.code(WASM, APP_HASH);
    rpc.instance(APP, { wasm: APP_HASH });
    const error = await expectReadbackError(resolver().contract(APP));
    expect(error.code).toBe("rpc_error");
  });
});

describe("fetchNetworkPassphrase (CORE-12)", () => {
  it("returns the network passphrase from getNetwork", async () => {
    expect(await fetchNetworkPassphrase({ rpcUrl: RPC_URL })).toBe(PUBLIC);
  });

  it("returns a different network passphrase when the server reports one", async () => {
    const testnetFetch: typeof globalThis.fetch = async () =>
      Response.json({ jsonrpc: "2.0", id: 1, result: { passphrase: TESTNET, protocolVersion: 25 } });
    expect(await fetchNetworkPassphrase({ rpcUrl: RPC_URL, fetch: testnetFetch })).toBe(TESTNET);
  });

  it("throws rpc_error when the server omits passphrase", async () => {
    const badFetch: typeof globalThis.fetch = async () =>
      Response.json({ jsonrpc: "2.0", id: 1, result: { protocolVersion: 25 } });
    const error = await expectReadbackError(fetchNetworkPassphrase({ rpcUrl: RPC_URL, fetch: badFetch }));
    expect(error.code).toBe("rpc_error");
  });

  it("throws rpc_error when the server is unreachable", async () => {
    const downFetch: typeof globalThis.fetch = () => Promise.reject(new Error("ECONNREFUSED"));
    const error = await expectReadbackError(fetchNetworkPassphrase({ rpcUrl: RPC_URL, fetch: downFetch }));
    expect(error.code).toBe("rpc_error");
  });
});

describe("archived contract RPC response (CORE-22)", () => {
  interface RecordedRpc {
    date: string;
    network: string;
    contract: string;
    request: { method: string; params: { keys: string[] } };
    answer: {
      jsonrpc: string;
      id: number;
      result: {
        entries: { key: string; xdr: string; lastModifiedLedgerSeq: number; liveUntilLedgerSeq: number; extXdr?: string }[];
        latestLedger: number;
      };
    };
  }

  const fixture = JSON.parse(
    readFileSync(new URL("../fixtures/rpc/archived-contract.json", import.meta.url), "utf8"),
  ) as RecordedRpc;
  const EXPECTED_WASM_HASH = "18051456816b66f12e773a56f77c5794fac1b1fb7ab6e22d4fad5a412770f73e";

  const replayFetch: typeof globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string; params?: { keys?: string[] } };
    if (body.method === fixture.request.method && body.params?.keys?.[0] === fixture.request.params.keys[0]) {
      return Response.json(fixture.answer);
    }
    return Response.json({ jsonrpc: "2.0", id: 1, result: { entries: [], latestLedger: fixture.answer.result.latestLedger } });
  };

  it("records a real archived contract instance (liveUntilLedgerSeq: 0) and resolves its Wasm hash", async () => {
    expect(fixture.network).toBe(PUBLIC);
    expect(fixture.answer.result.entries[0]?.liveUntilLedgerSeq).toBe(0);
    const info = await resolver({ fetch: replayFetch }).contract(fixture.contract);
    expect(info).toEqual({ kind: "wasm", wasmHash: EXPECTED_WASM_HASH, spec: null });
  });

  it("respects asOfLedger against the archived entry's lastModifiedLedgerSeq", async () => {
    const modified = fixture.answer.result.entries[0]?.lastModifiedLedgerSeq ?? 0;
    expect(await resolver({ fetch: replayFetch, asOfLedger: modified }).contract(fixture.contract))
      .toEqual({ kind: "wasm", wasmHash: EXPECTED_WASM_HASH, spec: null });
    expect(await resolver({ fetch: replayFetch, asOfLedger: modified - 1 }).contract(fixture.contract))
      .toEqual({ kind: "unresolved", reason: "state_changed_since" });
  });

  it("returns spec_missing (not contract_unresolved) in readInvocation when the archived instance resolves but code is absent", async () => {
    const descriptor = JSON.stringify({
      version: 1,
      wasm_hashes: [EXPECTED_WASM_HASH],
      functions: { transfer: { intent: "Send tokens" } },
    });
    const view = await readInvocation(
      { contract: fixture.contract, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(10))] },
      {
        networkPassphrase: PUBLIC,
        resolver: resolver({ fetch: replayFetch }),
        descriptors: { find: async (hash) => (hash === EXPECTED_WASM_HASH ? descriptor : null) },
      },
    );
    expect(view.described).toBe(false);
    if (view.described) throw new Error("expected raw view");
    expect(view.reason).toBe("spec_missing");
    expect(view.reasonText).toBe(en.reasons.spec_missing);
  });

  it("uses truthful wording for contract_unresolved when an RPC server returns no entry at all", async () => {
    const emptyFetch: typeof globalThis.fetch = async () =>
      Response.json({ jsonrpc: "2.0", id: 1, result: { entries: [], latestLedger: fixture.answer.result.latestLedger } });
    const view = await readInvocation(
      { contract: fixture.contract, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(10))] },
      {
        networkPassphrase: PUBLIC,
        resolver: resolver({ fetch: emptyFetch }),
        descriptors: { find: async () => null },
      },
    );
    expect(view.described).toBe(false);
    if (view.described) throw new Error("expected raw view");
    expect(view.reason).toBe("contract_unresolved");
    expect(view.reasonText).toBe(en.reasons.contract_unresolved);
    expect(en.reasons.contract_unresolved).not.toMatch(/does not exist|not exist/i);
  });
});

describe("fetchLatestLedger", () => {
  it("returns the latest ledger sequence from getLatestLedger", async () => {
    expect(await fetchLatestLedger({ rpcUrl: RPC_URL })).toBe(1000);
    const customFetch: typeof globalThis.fetch = async () =>
      Response.json({ jsonrpc: "2.0", id: 1, result: { id: "abc", protocolVersion: 30, sequence: 66285000 } });
    expect(await fetchLatestLedger({ rpcUrl: RPC_URL, fetch: customFetch })).toBe(66285000);
  });

  it("throws rpc_error when sequence is missing or not a number", async () => {
    for (const result of [{ protocolVersion: 30 }, { sequence: "66285000" }, { sequence: null }]) {
      const badFetch: typeof globalThis.fetch = async () => Response.json({ jsonrpc: "2.0", id: 1, result });
      const error = await expectReadbackError(fetchLatestLedger({ rpcUrl: RPC_URL, fetch: badFetch }));
      expect(error.code).toBe("rpc_error");
    }
  });

  it("throws rpc_error when the server is unreachable", async () => {
    const downFetch: typeof globalThis.fetch = () => Promise.reject(new Error("ECONNREFUSED"));
    const error = await expectReadbackError(fetchLatestLedger({ rpcUrl: RPC_URL, fetch: downFetch }));
    expect(error.code).toBe("rpc_error");
  });
});

describe("batching, contract limits, and cancellation (CORE-18)", () => {
  const uniqueContract = (prefix: string, index: number): string =>
    StrKey.encodeContract(Buffer.from(sha256(`${prefix}-${index}`), "hex"));

  const makeTreeTx = (contracts: string[]): string => {
    const [rootContract, ...rest] = contracts;
    if (!rootContract) throw new Error("need at least one contract");
    const rootNode = {
      contract: rootContract,
      fn: "hello",
      args: [addr(ALICE)],
      children: rest.map((id) => ({ contract: id, fn: "hello", args: [addr(ALICE)] })),
    };
    return envelope([
      invokeOp(
        { contract: rootContract, fn: "hello", args: [addr(ALICE)] },
        [authEntry(credentials.v2(ALICE), invocationJson(rootNode))],
      ),
    ]);
  };

  it("batches 200 distinct Wasm contracts in fewer than 10 RPC requests and describes all calls", async () => {
    const hash = rpc.code(WASM);
    const contracts = Array.from({ length: 200 }, (_, i) => uniqueContract("core18-batch", i));
    for (const id of contracts) rpc.instance(id, { wasm: hash });
    const desc = document({ hello: { intent: "Say hello", auth: ["to"], fields: [{ path: ["to"], label: "To" }] } }, hash);

    const txView = await readTransaction(makeTreeTx(contracts), {
      networkPassphrase: PUBLIC,
      resolver: resolver(),
      descriptors: { find: async (wanted) => (wanted === hash ? desc : null) },
    });

    expect(rpc.requests.length).toBeLessThan(10);
    const root = txView.operations[0]?.auth[0]?.root;
    expect(root).toBeDefined();
    if (!root || "kind" in root.invocation) throw new Error("expected invocation root");
    expect(root.invocation.described).toBe(true);
    expect(root.children).toHaveLength(199);
    for (const child of root.children) {
      if ("kind" in child.invocation) throw new Error("expected invocation child");
      expect(child.invocation.described).toBe(true);
    }
  });

  it("enforces the 200-contract limit: describes the first 200 and marks extras too_many_contracts without requesting them", async () => {
    const hash = rpc.code(WASM);
    const contracts = Array.from({ length: 205 }, (_, i) => uniqueContract("core18-limit", i));
    for (const id of contracts) rpc.instance(id, { wasm: hash });
    const desc = document({ hello: { intent: "Say hello", auth: ["to"], fields: [{ path: ["to"], label: "To" }] } }, hash);

    const txView = await readTransaction(makeTreeTx(contracts), {
      networkPassphrase: PUBLIC,
      resolver: resolver(),
      descriptors: { find: async (wanted) => (wanted === hash ? desc : null) },
    });

    const root = txView.operations[0]?.auth[0]?.root;
    if (!root || "kind" in root.invocation) throw new Error("expected invocation root");
    expect(root.invocation.described).toBe(true);
    expect(root.children).toHaveLength(204);

    // First 199 children (contracts 1..199, together with root = 200 distinct contracts) are described.
    for (let i = 0; i < 199; i++) {
      const child = root.children[i];
      if (!child || "kind" in child.invocation) throw new Error(`expected child ${i}`);
      expect(child.invocation.described, `child ${i}`).toBe(true);
    }
    // Remaining 5 children (contracts 200..204) exceed the default maxContracts=200 limit.
    for (let i = 199; i < 204; i++) {
      const child = root.children[i];
      if (!child || "kind" in child.invocation) throw new Error(`expected child ${i}`);
      expect(child.invocation.described, `child ${i}`).toBe(false);
      if (child.invocation.described) continue;
      expect(child.invocation.reason, `child ${i}`).toBe("too_many_contracts");
      expect(child.invocation.reasonText, `child ${i}`).toBe(en.reasons.too_many_contracts);
    }

    // Extra contracts beyond the limit must not have been requested from RPC.
    const requestedHex = rpc.requests
      .filter((r) => r.method === "getLedgerEntries")
      .flatMap((r) => ((r.params as { keys?: string[] }).keys ?? []).map((k) => Buffer.from(k, "base64").toString("hex")))
      .join(" ");
    for (const extra of contracts.slice(200)) {
      const rawHex = Buffer.from(StrKey.decodeContract(extra)).toString("hex");
      expect(requestedHex).not.toContain(rawHex);
    }
  });

  /** Changes the answer of the server for one ledger entry. */
  const corrupt = (change: (entry: { key: string; xdr: string }) => void): void => {
    const send = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const body = await (await send(input, init)).json() as { result?: { entries?: { key: string; xdr: string }[] } };
      body.result?.entries?.forEach(change);
      return Response.json(body);
    });
  };

  it.each(["code with a different hash", "an instance that cannot be read"])("%s affects only its own contract", async (damage) => {
    const [good, bad] = [uniqueContract("isolate", 0), uniqueContract("isolate", 1)];
    const other = wasmWithSpec([fnSpec("other", [])]);
    rpc.instance(good, { wasm: rpc.code(WASM) });
    rpc.instance(bad, { wasm: rpc.code(other) });
    const badId = Buffer.from(StrKey.decodeContract(bad));
    corrupt((entry) => {
      if (damage === "an instance that cannot be read") {
        if (Buffer.from(entry.key, "base64").includes(badId)) entry.xdr = "AAAA";
        return;
      }
      const bytes = Buffer.from(entry.xdr, "base64");
      const at = bytes.indexOf(Buffer.from(other));
      if (at < 0) return;
      bytes.writeUInt8(bytes.readUInt8(at + other.length - 1) ^ 1, at + other.length - 1);
      entry.xdr = bytes.toString("base64");
    });
    const one = resolver();
    const found = await one.contracts?.([good, bad]);
    expect(found?.get(good)).toMatchObject({ kind: "wasm" });
    expect(found?.has(bad)).toBe(false);
    expect((await expectReadbackError(one.contract(bad))).code).toBe("rpc_error");

    const view = await readTransaction(
      envelope([good, bad].map((id) => invokeOp({ contract: id, fn: "hello", args: [addr(BOB)] })), ALICE),
      { networkPassphrase: PUBLIC, resolver: resolver(), descriptors: { find: async () => null } },
    );
    expect(view.operations.map(({ invocation }) => invocation?.described === false && invocation.reason))
      .toEqual(["no_descriptor", "contract_source_failed"]);
  });

  it("cancels cleanly with ReadbackError('aborted') when AbortSignal is aborted", async () => {
    const hash = rpc.code(WASM);
    rpc.instance(APP, { wasm: hash });
    const desc = document({ hello: { intent: "Say hello", auth: ["to"], fields: [{ path: ["to"], label: "To" }] } }, hash);
    const tx = makeTreeTx([APP]);

    // Pre-aborted signal makes zero RPC requests.
    const preAborted = new AbortController();
    preAborted.abort();
    const err1 = await expectReadbackError(readTransaction(tx, {
      networkPassphrase: PUBLIC,
      resolver: resolver({ signal: preAborted.signal }),
      descriptors: { find: async () => desc },
      signal: preAborted.signal,
    }));
    expect(err1.code).toBe("aborted");
    expect(rpc.requests).toHaveLength(0);

    // Mid-flight abort stops further RPC requests.
    const midFlight = new AbortController();
    let calls = 0;
    const abortingFetch: typeof globalThis.fetch = async (_input, init) => {
      calls++;
      if (calls === 1) {
        midFlight.abort();
        throw init?.signal?.reason ?? new DOMException("The operation was aborted.", "AbortError");
      }
      throw new Error("should not make further RPC calls after abort");
    };
    const err2 = await expectReadbackError(readTransaction(tx, {
      networkPassphrase: PUBLIC,
      resolver: resolver({ fetch: abortingFetch, signal: midFlight.signal }),
      descriptors: { find: async () => desc },
      signal: midFlight.signal,
    }));
    expect(err2.code).toBe("aborted");
    expect(calls).toBe(1);
  });
});
