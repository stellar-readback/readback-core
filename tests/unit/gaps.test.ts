// PRD R11, S3 (CORE-4 and CORE-5): unshownMembers and outsideFields
import { describe, expect, it } from "vitest";
import { readInvocation } from "../../src/index.ts";
import { call, field } from "../helpers/app.ts";
import {
  addr, ALICE, APP, APP_HASH, BOB, context, document, fnSpec, i128, type Json, struct, structSpec, tupleOf, u64, udt, val, vecOf,
} from "../helpers/build.ts";
import { described } from "../helpers/expect.ts";

describe("members with no label (CORE-4)", () => {
  it("a struct with a labelled amount and a receiver with no label gives 1", async () => {
    const order = struct({ amount: i128(500), asset: addr(BOB), expires: u64(9000) });
    const view = described(await call("order", [order], [
      field(["order", "amount"], { label: "Amount" }),
      field(["order", "expires"], { label: "Expires" }),
    ]));
    expect(view.unshownMembers).toBe(1);
    expect(view.omitted).toBe(0);
    expect(view.unshownItems).toBeUndefined();
  });

  it("a tuple with a labelled amount and a receiver with no label gives 1", async () => {
    const step = { vec: [addr(BOB), i128(100)] };
    const view = described(await call("chain", [{ vec: [step] }], [field(["steps", 0, 1], { label: "Amount" })]));
    expect(view.unshownMembers).toBe(1);
    expect(view.omitted).toBe(0);
    expect(view.unshownItems).toBeUndefined();
  });

  it("a struct with a label for each member gives undefined (0)", async () => {
    const order = struct({ amount: i128(500), asset: addr(BOB), expires: u64(9000) });
    const view = described(await call("order", [order], [
      field(["order", "amount"], { label: "Amount" }),
      field(["order", "asset"], { label: "Receiver" }),
      field(["order", "expires"], { label: "Expires" }),
    ]));
    expect(view.unshownMembers).toBeUndefined();
    expect(view.omitted).toBe(0);
  });

  it("nested structs count each unreached member, and an unreached nested struct counts as 1", async () => {
    const spec = [
      structSpec("Inner", [["amount", "i128"], ["receiver", "address"]]),
      structSpec("Outer", [["primary", udt("Inner")], ["backup", udt("Inner")], ["tag", "u32"]]),
      fnSpec("submit", [["outer", udt("Outer")]]),
    ];
    const inner = struct({ amount: i128(10), receiver: addr(BOB) });
    const outer = struct({ primary: inner, backup: inner, tag: { u32: 1 } });
    const doc = document({
      submit: {
        intent: "Submit order",
        fields: [{ path: ["outer", "primary", "amount"], label: "Amount" }],
      },
    });
    const ctx = context({
      contracts: { [APP]: { kind: "wasm", wasmHash: APP_HASH, spec } },
      descriptors: { [APP_HASH]: doc },
    });
    const view = described(await readInvocation({ contract: APP, functionName: "submit", args: [val(outer)] }, ctx));
    // Outer has 2 unreached members (backup counted as 1, tag counted as 1) + Inner(primary) has 1 unreached member (receiver) = 3.
    expect(view.unshownMembers).toBe(3);
  });

  it("a parameter with no label is counted in omitted only", async () => {
    const spec = [
      structSpec("Extra", [["a", "i128"], ["b", "address"]]),
      fnSpec("two", [["amount", "i128"], ["extra", udt("Extra")]]),
    ];
    const doc = document({
      two: { intent: "Send", fields: [{ path: ["amount"], label: "Amount" }] },
    });
    const ctx = context({
      contracts: { [APP]: { kind: "wasm", wasmHash: APP_HASH, spec } },
      descriptors: { [APP_HASH]: doc },
    });
    const view = described(await readInvocation(
      { contract: APP, functionName: "two", args: [val(i128(5)), val(struct({ a: i128(1), b: addr(BOB) }))] },
      ctx,
    ));
    expect(view.omitted).toBe(1);
    expect(view.unshownMembers).toBeUndefined();
  });

  it("a list item with no label is counted in unshownItems only", async () => {
    const step = { vec: [addr(BOB), i128(100)] };
    const view = described(await call("chain", [{ vec: [step, step] }], [
      field(["steps", 0, 0], { label: "Receiver" }),
      field(["steps", 0, 1], { label: "Amount" }),
    ]));
    expect(view.unshownItems).toBe(1);
    expect(view.unshownMembers).toBeUndefined();
  });
});

describe("fields outside a list (CORE-5)", () => {
  it("a pool call with 1 action and labels for 8 gives 14 outside fields and 0 missing parameter values", async () => {
    const spec = [
      structSpec("Request", [["amount", "i128"], ["request_type", "u32"]]),
      fnSpec("submit", [["from", "address"], ["requests", vecOf(udt("Request"))]]),
    ];
    const fields: Json[] = [{ path: ["from"], label: "Account" }];
    for (let i = 0; i < 8; i++) {
      fields.push({ path: ["requests", i, "request_type"], label: `Action ${i + 1}` });
      fields.push({ path: ["requests", i, "amount"], label: `Amount ${i + 1}` });
    }
    const doc = document({ submit: { intent: "Use a lending pool", fields } });
    const ctx = context({
      contracts: { [APP]: { kind: "wasm", wasmHash: APP_HASH, spec } },
      descriptors: { [APP_HASH]: doc },
    });
    const req = struct({ amount: i128(100), request_type: { u32: 0 } });
    const view = described(await readInvocation(
      { contract: APP, functionName: "submit", args: [val(addr(ALICE)), val({ vec: [req] })] },
      ctx,
    ));
    expect(view.outsideFields).toBe(14);
    expect(view.omitted).toBe(14);
    expect(view.omitted - (view.outsideFields ?? 0)).toBe(0);
    expect(view.unshownItems).toBeUndefined();
    expect(view.unshownMembers).toBeUndefined();
  });

  it("omitted keeps the number that the standard demands alongside outsideFields", async () => {
    const spec = [
      fnSpec("batch", [["owner", "address"], ["items", vecOf(tupleOf("address", "i128"))]]),
    ];
    const doc = document({
      batch: {
        intent: "Batch transfer",
        fields: [
          { path: ["items", 0, 0], label: "Recipient 1" },
          { path: ["items", 0, 1], label: "Amount 1" },
          { path: ["items", 1, 0], label: "Recipient 2" },
          { path: ["items", 1, 1], label: "Amount 2" },
        ],
      },
    });
    const ctx = context({
      contracts: { [APP]: { kind: "wasm", wasmHash: APP_HASH, spec } },
      descriptors: { [APP_HASH]: doc },
    });
    const item = { vec: [addr(BOB), i128(10)] };
    const view = described(await readInvocation(
      { contract: APP, functionName: "batch", args: [val(addr(ALICE)), val({ vec: [item] })] },
      ctx,
    ));
    // 1 omitted parameter ("owner") + 2 fields outside the list = 3 total omitted, 2 outsideFields
    expect(view.omitted).toBe(3);
    expect(view.outsideFields).toBe(2);
    expect(view.unshownMembers).toBeUndefined();
  });

  it("a clean call with all fields in bounds leaves outsideFields undefined", async () => {
    const view = described(await call("list", [{ vec: [i128(10)] }], [field(["items", 0], { label: "First" })]));
    expect(view.outsideFields).toBeUndefined();
    expect(view.omitted).toBe(0);
  });
});
