// PRD S10 (CORE-6): distinguish failed data sources from empty data sources
import * as xdr from "@stellar/stellar-sdk/xdr";
import { afterEach, describe, expect, it, vi } from "vitest";
import { en, readInvocation } from "../../src/index.ts";
import { createRpcResolver } from "../../src/rpc.ts";
import { TOKEN_DOC, world } from "../helpers/app.ts";
import { addr, ALICE, BOB, context, document, fnSpec, i128, PUBLIC, TOKEN, TOKEN_HASH, val } from "../helpers/build.ts";
import { asText, described, expectRaw } from "../helpers/expect.ts";
import { FakeLedger, type Params, wasmWithSpec } from "../helpers/fake-ledger.ts";
import { RPC_URL } from "../helpers/fake-rpc.ts";

afterEach(() => { vi.unstubAllGlobals(); });

const TRANSFER_CALL = { contract: TOKEN, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(250_000_000))] };

describe("a source that failed (CORE-6)", () => {
  it("a failed token request is marked, and is not the same as a token with no scale", async () => {
    const emptyCtx = context(world({}, { tokens: { [TOKEN]: [] } }));
    const emptyView = described(await readInvocation(TRANSFER_CALL, emptyCtx));
    expect(emptyView.fields[0]).toMatchObject({ value: "250000000 (raw units)", unscaled: true });
    expect(emptyView.fields[0]?.tokenFailed).toBeUndefined();

    const base = context(world());
    const failedCtx = {
      ...base,
      resolver: {
        contract: (id: string) => base.resolver.contract(id),
        token: () => Promise.reject(new Error("RPC unreachable")),
      },
    };
    const failedView = described(await readInvocation(TRANSFER_CALL, failedCtx));
    expect(failedView.fields[0]).toMatchObject({ value: "250000000 (raw units)", unscaled: true, tokenFailed: true });
  });

  it("a failed label source is not the same as no label file", async () => {
    const missingCtx = context({ contracts: world().contracts, descriptors: {} });
    expectRaw(await readInvocation(TRANSFER_CALL, missingCtx), "no_descriptor");

    const base = context(world());
    const failedCtx = {
      ...base,
      descriptors: {
        find: () => Promise.reject(new Error("descriptor host down")),
      },
    };
    expectRaw(await readInvocation(TRANSFER_CALL, failedCtx), "descriptor_source_failed", ["Send tokens", "Recipient"]);
  });

  it("a failed token request in createRpcResolver reaches the view, while a contract without token functions does not", async () => {
    const wasm = wasmWithSpec([
      fnSpec("transfer", [["from", "address"], ["to", "muxed_address"], ["amount", "i128"]]),
    ]);
    const ledger = new FakeLedger();
    const hash = ledger.code(wasm);
    ledger.instance(TOKEN, { wasm: hash });

    const descriptor = document({
      transfer: {
        intent: "Send tokens",
        auth: ["from"],
        fields: [
          { path: ["amount"], label: "Amount", format: "amount", token: { self: true } },
          { path: ["to"], label: "Recipient" },
          { path: ["from"], label: "From" },
        ],
      },
    }, hash);

    // Case 1: simulateTransaction fails with network/HTTP error -> tokenFailed: true
    const failingFetch: typeof globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id: unknown; method: string; params: Params };
      if (body.method === "simulateTransaction") throw new Error("network reset");
      return Response.json(ledger.reply(body));
    };
    const failView = described(await readInvocation(TRANSFER_CALL, {
      networkPassphrase: PUBLIC,
      resolver: createRpcResolver({ rpcUrl: RPC_URL, networkPassphrase: PUBLIC, fetch: failingFetch }),
      descriptors: { find: async (h) => (h === hash ? descriptor : null) },
    }));
    expect(failView.fields[0]).toMatchObject({ value: "250000000 (raw units)", unscaled: true, tokenFailed: true });

    // Only the request for the scale fails. The symbol is known, but the raw number still comes from a failure.
    const failScale: typeof globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id: unknown; method: string; params: Params };
      if (body.method === "simulateTransaction") {
        const asked = JSON.stringify(xdr.TransactionEnvelope.fromXdr((body.params as unknown as { transaction: string }).transaction, "base64").toJson());
        if (asked.includes("decimals")) throw new Error("network reset");
      }
      return Response.json(ledger.reply(body));
    };
    const scaleView = described(await readInvocation(TRANSFER_CALL, {
      networkPassphrase: PUBLIC,
      resolver: createRpcResolver({ rpcUrl: RPC_URL, networkPassphrase: PUBLIC, fetch: failScale }),
      descriptors: { find: async (h) => (h === hash ? descriptor : null) },
    }));
    expect(scaleView.fields[0]).toMatchObject({ unscaled: true, tokenFailed: true });

    // Case 2: simulateTransaction succeeds with a simulation error (contract has no decimals/symbol) -> tokenFailed is NOT set
    const okFetch: typeof globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id: unknown; method: string; params: Params };
      return Response.json(ledger.reply(body));
    };
    const noMetaView = described(await readInvocation(TRANSFER_CALL, {
      networkPassphrase: PUBLIC,
      resolver: createRpcResolver({ rpcUrl: RPC_URL, networkPassphrase: PUBLIC, fetch: okFetch }),
      descriptors: { find: async (h) => (h === hash ? descriptor : null) },
    }));
    expect(noMetaView.fields[0]).toMatchObject({ value: "250000000 (raw units)", unscaled: true });
    expect(noMetaView.fields[0]?.tokenFailed).toBeUndefined();
  });

  it("the text for the failure is in the en pack", () => {
    expect(en.reasons.descriptor_source_failed.trim()).not.toBe("");
    expect(en.reasons.descriptor_source_failed).not.toBe(en.reasons.no_descriptor);
    expect(en.reasons.descriptor_source_failed).not.toMatch(/\bsafe(ly)?\b|\btrusted\b|\bverified contract\b/i);
  });

  it("the message of the server is not in the view", async () => {
    const secret = "SECRET_UPSTREAM_FAILURE_DETAIL_98765";
    const base = context(world({}, { descriptors: { [TOKEN_HASH]: TOKEN_DOC } }));

    const descFailed = await readInvocation(TRANSFER_CALL, {
      ...base,
      descriptors: { find: () => Promise.reject(new Error(secret)) },
    });
    expect(asText(descFailed)).not.toContain(secret);

    const tokenFailed = await readInvocation(TRANSFER_CALL, {
      ...base,
      resolver: {
        contract: (id) => base.resolver.contract(id),
        token: () => Promise.reject(new Error(secret)),
      },
    });
    expect(asText(tokenFailed)).not.toContain(secret);
  });
});
