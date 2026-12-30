// SEP 5.2: authorization entries
import { describe, expect, it } from "vitest";
import { type AuthEntryView, readAuthPreimage, readTransaction, type TransactionView } from "../../src/index.ts";
import { field, INTENT, LABEL, SECRETS, world } from "../helpers/app.ts";
import {
  addr, ALICE, APP, authEntry, BOB, CAROL, context, contract, credentials, envelope, feeBump, i128, invocationJson, invokeOp,
  type Json, legacyPreimage, muxedAccount, type Node, preimageWithAddress, TESTNET, TOKEN, XLM_SAC,
} from "../helpers/build.ts";
import { asText, described, expectNoLeak, expectRaw, expectReadbackError, invocationOf } from "../helpers/expect.ts";

const WITH_AUTH = { pay: { intent: INTENT, auth: ["user"], fields: [{ path: ["user"], label: LABEL }] } };
const NO_AUTH = { pay: { intent: INTENT, fields: [{ path: ["user"], label: LABEL }] } };

const burn = (from: string): Node => ({ contract: XLM_SAC, fn: "burn", args: [addr(from), i128(10_000_000)] });
const pay = (user: string, ...children: Node[]): Node => ({ contract: APP, fn: "pay", args: [addr(user), addr(TOKEN), i128(5)], children });

const ctx = (functions: Record<string, Json> = WITH_AUTH) => context(world(functions, {
  contracts: { [XLM_SAC]: { kind: "stellar_asset", asset: "native" } },
  tokens: { [TOKEN]: [{ decimals: 7, symbol: "POOL", source: "curated" }] },
}));

function onlyEntry(view: TransactionView): AuthEntryView {
  const entry = view.operations[0]?.auth[0];
  if (!entry) throw new Error(`expected an authorization entry, got ${asText(view)}`);
  return entry;
}

/** Reads one entry in a transaction. The host call is different from the root node, so that the entry is not left out. */
async function readEntry(creds: Json, root: Node, functions?: Record<string, Json>): Promise<AuthEntryView> {
  const host: Node = { contract: contract(99), fn: "host", args: [] };
  return onlyEntry(await readTransaction(envelope([invokeOp(host, [authEntry(creds, invocationJson(root))])]), ctx(functions)));
}

const root = (entry: AuthEntryView) => invocationOf(entry.root);
const child = (entry: AuthEntryView, index = 0) => invocationOf(entry.root.children[index]);

describe("source account credentials", () => {
  const entry = authEntry(credentials.source(), invocationJson(pay(ALICE, burn(ALICE))));

  it("the authorizer is the source of the transaction", async () => {
    const view = onlyEntry(await readTransaction(envelope([invokeOp(pay(ALICE), [entry])], ALICE), ctx()));
    expect(view).toMatchObject({ credentials: "source_account", authorizer: ALICE, expirationLedger: null, addressNotSigned: false });
    expect(described(root(view)).intent).toBe(INTENT);
    expect(described(child(view)).fields[0]?.value).toBe("1 XLM");
  });

  it("the source of the operation replaces it", async () => {
    const view = onlyEntry(await readTransaction(envelope([invokeOp(pay(ALICE), [entry], BOB)], ALICE), ctx()));
    expect(view.authorizer).toBe(BOB);
    expectRaw(root(view), "not_authorizer", SECRETS);
  });

  it("a muxed source counts as its account", async () => {
    for (const text of [
      envelope([invokeOp(pay(ALICE), [entry])], muxedAccount(1, 5n)),
      envelope([invokeOp(pay(ALICE), [entry], muxedAccount(1, 5n))], BOB),
    ]) {
      const view = onlyEntry(await readTransaction(text, ctx()));
      expect(view.authorizer).toBe(ALICE);
      described(root(view));
    }
  });

  it("a fee-bump transaction uses the source of the inner transaction", async () => {
    const view = await readTransaction(feeBump([invokeOp(pay(ALICE), [entry])], ALICE, CAROL), ctx());
    expect(view).toMatchObject({ source: ALICE, feeSource: CAROL });
    expect(onlyEntry(view).authorizer).toBe(ALICE);
    described(root(onlyEntry(view)));
  });
});

describe("address credentials that sign the address", () => {
  it.each<[AuthEntryView["credentials"], Json]>([
    ["address_v2", credentials.v2(BOB, 1234)],
    ["address_with_delegates", credentials.delegates(BOB, CAROL, 1234)],
  ])("%s", async (name, creds) => {
    const view = await readEntry(creds, pay(BOB, burn(BOB)));
    expect(view).toMatchObject({ credentials: name, authorizer: BOB, expirationLedger: 1234, addressNotSigned: false });
    described(root(view));
    described(child(view));
  });

  it("a delegate is not the authorizer", async () => {
    expectRaw(root(await readEntry(credentials.delegates(BOB, CAROL), pay(CAROL))), "not_authorizer", SECRETS);
  });

  it("each node is checked alone: a raw root can have a described child", async () => {
    const view = await readEntry(credentials.v2(BOB), pay(BOB, burn(BOB)), NO_AUTH);
    expectRaw(root(view), "no_auth_path", SECRETS);
    expect(described(child(view)).intent).toBe("Burn tokens");
  });

  it("a child that spends from another account is raw", async () => {
    const view = await readEntry(credentials.v2(BOB), pay(BOB, burn(CAROL), burn(BOB)));
    described(root(view));
    expectRaw(child(view, 0), "not_authorizer", ["Burn tokens", "XLM"]);
    described(child(view, 1));
  });
});

describe("legacy address credentials", () => {
  it("shows that the signature does not cover the address", async () => {
    const view = await readEntry(credentials.legacy(BOB, 1234), pay(BOB));
    expect(view).toMatchObject({ credentials: "address", authorizer: BOB, expirationLedger: 1234, addressNotSigned: true });
  });

  it("describes the children if the root is described", async () => {
    const view = await readEntry(credentials.legacy(BOB), pay(BOB, burn(BOB)));
    described(root(view));
    described(child(view));
  });

  it("each child must still pass its own checks", async () => {
    const view = await readEntry(credentials.legacy(BOB), pay(BOB, burn(CAROL)));
    described(root(view));
    expectRaw(child(view), "not_authorizer", ["Burn tokens"]);
  });

  it.each<[string, Node, Record<string, Json>]>([
    ["with no auth path", pay(BOB, burn(BOB)), NO_AUTH],
    ["with no descriptor", pay(BOB, burn(BOB)), {}],
    ["for another address", pay(CAROL, burn(BOB)), WITH_AUTH],
  ])("a root %s makes every node raw", async (_name, tree, functions) => {
    const view = await readEntry(credentials.legacy(BOB), tree, functions);
    expect(root(view).described).toBe(false);
    expectRaw(child(view), "legacy_root_not_described", [...SECRETS, "Burn tokens", "XLM"]);
  });

  it("the rule reaches the lowest level", async () => {
    const view = await readEntry(credentials.legacy(BOB), pay(BOB, pay(BOB, burn(BOB))), NO_AUTH);
    expectRaw(invocationOf(view.root.children[0]?.children[0]), "legacy_root_not_described", ["Burn tokens"]);
  });
});

describe("raw nodes", () => {
  it("have no names from the interface", async () => {
    const view = await readEntry(credentials.v2(BOB), pay(CAROL));
    expectRaw(root(view), "not_authorizer", SECRETS);
    expect(root(view).raw.map(({ label, value }) => [label, value])).toEqual([["arg 0", CAROL], ["arg 1", TOKEN], ["arg 2", "5"]]);
  });

  it("other arguments than the function has are not labelled (freighter#2196)", async () => {
    const node: Node = { contract: APP, fn: "pay", args: [addr(TOKEN), addr(TOKEN), i128(5)] };
    const view = root(await readEntry(credentials.v2(BOB), node));
    expectRaw(view, "not_authorizer", SECRETS);
    expect(view.raw[0]?.label).toBe("arg 0");
  });

  it("another number of arguments is argument_mismatch", async () => {
    expectRaw(root(await readEntry(credentials.v2(BOB), { ...pay(BOB), args: [addr(BOB)] })), "argument_mismatch", SECRETS);
  });

  it("a function with no auth path is described as the host call only", async () => {
    const entry = authEntry(credentials.v2(BOB), invocationJson(pay(BOB)));
    const view = await readTransaction(envelope([invokeOp(pay(BOB), [entry])]), ctx(NO_AUTH));
    described(view.operations[0]?.invocation);
    expectRaw(root(onlyEntry(view)), "no_auth_path", SECRETS);
  });

  it("a described node also keeps its raw view", async () => {
    expect(root(await readEntry(credentials.v2(BOB), pay(BOB))).raw.map((line) => line.value)).toEqual([BOB, TOKEN, "5"]);
  });
});

describe("the tree", () => {
  it("keeps the order and the levels", async () => {
    const names = (node: AuthEntryView["root"]): unknown[] => [invocationOf(node).functionName, ...node.children.map(names)];
    const tree: Node = { contract: APP, fn: "a", args: [], children: [
      { contract: APP, fn: "b", args: [], children: [{ contract: APP, fn: "c", args: [] }] }, { contract: APP, fn: "d", args: [] },
    ] };
    expect(names((await readEntry(credentials.v2(BOB), tree)).root)).toEqual(["a", ["b", ["c"]], ["d"]]);
  });

  it("shows a contract creation raw, with its children", async () => {
    const wasm = "ab".repeat(32);
    const creation: Json = {
      function: { create_contract_v2_host_fn: {
        contract_id_preimage: { address: { address: BOB, salt: "cd".repeat(32) } }, executable: { wasm }, constructor_args: [i128(123456)],
      } },
      sub_invocations: [invocationJson(burn(BOB))],
    };
    const host: Node = { contract: contract(99), fn: "host", args: [] };
    const view = onlyEntry(await readTransaction(envelope([invokeOp(host, [authEntry(credentials.v2(BOB), creation)])]), ctx()));
    expect(view.root.invocation).toMatchObject({ kind: "creation" });
    for (const part of [wasm, BOB, "cd".repeat(32), "123456"]) expect(asText(view.root.invocation)).toContain(part);
    described(child(view));
  });

  it("shows every entry", async () => {
    const entries = [ALICE, BOB, CAROL].map((who) => authEntry(credentials.v2(who), invocationJson(pay(who))));
    const view = await readTransaction(envelope([invokeOp(pay(ALICE), entries)]), ctx());
    expect(view.operations[0]?.auth.map((entry) => entry.authorizer)).toEqual([ALICE, BOB, CAROL]);
  });
});

describe("one entry signed alone", () => {
  it("with the address in the preimage: described", async () => {
    const view = await readAuthPreimage(preimageWithAddress(BOB, invocationJson(pay(BOB, burn(BOB))), 4321), ctx());
    expect(view).toMatchObject({ authorizer: BOB, expirationLedger: 4321, addressNotSigned: false });
    expect(view.credentials).toBe("address_v2");
    described(root(view));
    described(child(view));
  });

  it("with the address of another account: raw", async () => {
    expectRaw(root(await readAuthPreimage(preimageWithAddress(BOB, invocationJson(pay(CAROL))), ctx())), "not_authorizer", SECRETS);
  });

  it("legacy preimage: no authorizer, and every node is raw", async () => {
    const view = await readAuthPreimage(legacyPreimage(invocationJson(pay(BOB, burn(BOB))), 4321), ctx());
    expect(view).toMatchObject({ credentials: "legacy_preimage", authorizer: null, expirationLedger: 4321, addressNotSigned: true });
    expectRaw(root(view), "legacy_preimage", SECRETS);
    expectRaw(child(view), "legacy_preimage", ["Burn tokens", "XLM"]);
    expectNoLeak(view, SECRETS);
  });

  it("for another network: refused", async () => {
    const text = preimageWithAddress(BOB, invocationJson(pay(BOB)), 4321, TESTNET);
    expect((await expectReadbackError(readAuthPreimage(text, ctx()))).code).toBe("wrong_network");
  });
});

describe("fields of the described view", () => {
  it("self is the contract of the node (SEP 5.2)", async () => {
    const node: Node = { contract: TOKEN, fn: "burn", args: [addr(BOB), i128(20_000_000)] };
    expect(described(root(await readEntry(credentials.v2(BOB), node))).fields[0]?.value).toBe("2 POOL");
  });

  it("a failed format in a node makes that node raw", async () => {
    const functions = { pay: { intent: INTENT, auth: ["user"], fields: [field(["amount"], { format: "enum", values: { "1": "One" } })] } };
    // i128 is not a type that enum accepts, so the descriptor is invalid
    expectRaw(root(await readEntry(credentials.v2(BOB), pay(BOB), functions)), "invalid_descriptor", SECRETS);
  });
});
