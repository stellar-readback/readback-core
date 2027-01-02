// Unit tests for createMemorySpecCache and RpcOptions.specCache (Idea #7).
import { describe, expect, it } from "vitest";
import { createMemorySpecCache, createRpcResolver } from "../../src/rpc.ts";
import { wasmHash } from "../../src/spec.ts";
import { contract } from "../helpers/build.ts";
import { FakeLedger, type Params, wasmWithSpec } from "../helpers/fake-ledger.ts";

const CONTRACT = contract(1);
const MAINNET = "Public Global Stellar Network ; September 2015";

describe("createMemorySpecCache and specCache", () => {
  it("evicts the least-recently-used entry when maxEntries is exceeded", () => {
    const cache = createMemorySpecCache(2);
    cache.set("aa", []);
    cache.set("bb", []);
    // Touch "aa" so "bb" becomes oldest
    expect(cache.get("aa")).toEqual([]);
    cache.set("cc", null);
    expect(cache.get("bb")).toBeUndefined();
    expect(cache.get("aa")).toEqual([]);
    expect(cache.get("cc")).toBeNull();
  });

  it("skips Wasm getLedgerEntries on a second resolver sharing the same specCache", async () => {
    const ledger = new FakeLedger();
    const code = wasmWithSpec([]);
    const hash = wasmHash(code);
    ledger.code(code, hash);
    ledger.instance(CONTRACT, { wasm: hash });

    let rpcCalls = 0;
    const fakeFetch: typeof fetch = async (_url, init) => {
      rpcCalls++;
      const req = JSON.parse(String(init?.body)) as { id: unknown; method: string; params: Params };
      return new Response(JSON.stringify(ledger.reply(req)), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    const specCache = createMemorySpecCache(16);
    const first = createRpcResolver({ rpcUrl: "https://rpc.example", networkPassphrase: MAINNET, fetch: fakeFetch, specCache });
    const info1 = await first.contract(CONTRACT);
    expect(info1.kind).toBe("wasm");
    expect(rpcCalls).toBe(2); // 1 for instance + 1 for Wasm code

    const second = createRpcResolver({ rpcUrl: "https://rpc.example", networkPassphrase: MAINNET, fetch: fakeFetch, specCache });
    const info2 = await second.contract(CONTRACT);
    expect(info2).toEqual(info1);
    expect(rpcCalls).toBe(3); // only 1 for instance; Wasm code served from specCache
  });
});
