// PRD R7, E12 (CORE-17): delegate accounts on address_with_delegates authorization entries
import { describe, expect, it } from "vitest";
import { readAuthPreimage, readTransaction } from "../../src/index.ts";
import {
  account, addr, ALICE, authEntry, BOB, CAROL, context, credentials, envelope, i128, invocationJson, invokeOp, type Json, preimageWithAddress, TOKEN,
} from "../helpers/build.ts";

const DAVE = account(4);
const CALL = { contract: TOKEN, fn: "transfer", args: [addr(ALICE), addr(BOB), i128(10)] };

function withDelegates(delegates: Json[]): Json {
  return {
    address_with_delegates: {
      address_credentials: { address: ALICE, nonce: "7", signature_expiration_ledger: 5000, signature: "void" },
      delegates,
    },
  };
}

describe("delegate accounts (CORE-17)", () => {
  it("two delegates give both addresses", async () => {
    const creds = withDelegates([
      { address: BOB, signature: "void", nested_delegates: [] },
      { address: CAROL, signature: "void", nested_delegates: [] },
    ]);
    const view = await readTransaction(envelope([invokeOp(CALL, [authEntry(creds, invocationJson(CALL))])]), context());
    const entry = view.operations[0]?.auth[0];
    expect(entry?.credentials).toBe("address_with_delegates");
    expect(entry?.authorizer).toBe(ALICE);
    expect(entry?.delegates).toEqual([
      { address: BOB, delegates: [] },
      { address: CAROL, delegates: [] },
    ]);
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("a delegate below a delegate is in the view", async () => {
    const creds = withDelegates([
      {
        address: BOB,
        signature: "void",
        nested_delegates: [
          { address: CAROL, signature: "void", nested_delegates: [{ address: DAVE, signature: "void", nested_delegates: [] }] },
        ],
      },
    ]);
    const view = await readTransaction(envelope([invokeOp(CALL, [authEntry(creds, invocationJson(CALL))])]), context());
    expect(view.operations[0]?.auth[0]?.delegates).toEqual([
      {
        address: BOB,
        delegates: [{ address: CAROL, delegates: [{ address: DAVE, delegates: [] }] }],
      },
    ]);
  });

  it("other credentials give no delegate list", async () => {
    const entries = [
      authEntry(credentials.source(), invocationJson(CALL)),
      authEntry(credentials.legacy(ALICE), invocationJson(CALL)),
      authEntry(credentials.v2(ALICE), invocationJson(CALL)),
    ];
    const view = await readTransaction(envelope([invokeOp(CALL, entries)]), context());
    for (const entry of view.operations[0]?.auth ?? []) {
      expect(entry.delegates).toBeUndefined();
    }
  });

  it("a permission that is signed alone does not say that there are no delegates", async () => {
    const entry = await readAuthPreimage(preimageWithAddress(ALICE, invocationJson(CALL)), context());
    expect(entry.delegates).toBeUndefined();
    expect("delegates" in entry).toBe(false);
  });
});
