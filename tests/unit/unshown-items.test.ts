// `unshownItems`: a call must not hide a list item behind the items that a label file shows (SPEC section 2, rule 2)
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../src/index.ts";
import { call, field, INTENT, world } from "../helpers/app.ts";
import { addr, ALICE, APP, authEntry, BOB, context, contract, credentials, envelope, i128, invocationJson, invokeOp, type Json, struct } from "../helpers/build.ts";
import { described, invocationOf } from "../helpers/expect.ts";

const list = (...items: number[]): Json => ({ vec: items.map(i128) });
const count = async (fn: string, args: Json[], ...paths: Json[]): Promise<number | undefined> =>
  described(await call(fn, args, paths.map((path) => field(path)))).unshownItems;

describe("items that no label shows", () => {
  it.each<[string, number[], Json[], number | undefined]>([
    ["one of one", [10], [["items", 0]], undefined],
    ["one of three", [10, 20, 30], [["items", 0]], 2],
    ["first and last of three", [10, 20, 30], [["items", 0], ["items", -1]], 1],
    ["all of three", [10, 20, 30], [["items", 0], ["items", 1], ["items", 2]], undefined],
    ["two paths to one item count one time", [10, 20, 30], [["items", 0], ["items", -3]], 2],
    ["a label past the end does not hide an item", [10, 20], [["items", 0], ["items", 7]], 1],
    ["a label before the start does not hide an item", [10, 20], [["items", 0], ["items", -7]], 1],
    ["only labels past the end", [10, 20], [["items", 7]], 2],
    ["an empty list", [], [["items", 0]], undefined],
    ["the full list has one label", [10, 20, 30], [["items"]], undefined],
  ])("%s", async (_name, items, paths, expected) => {
    expect(await count("list", [list(...items)], ...paths)).toBe(expected);
  });

  it("a list of tuples", async () => {
    const step = { vec: [addr(BOB), i128(1)] };
    expect(await count("chain", [{ vec: [step, step, step] }], ["steps", 0, 1])).toBe(2);
  });

  it("a list in a struct", async () => {
    expect(await count("basket", [struct({ items: list(1, 2, 3, 4) })], ["basket", "items", 0])).toBe(3);
  });

  it("a list in a list: one row, and one item of the first row", async () => {
    expect(await count("grid", [{ vec: [list(1, 2), list(3)] }], ["rows", 0, 0])).toBe(2);
  });

  it("a tuple is not a list", async () => {
    expect(await count("pair", [{ vec: [addr(BOB), i128(1)] }], ["pair", 0])).toBeUndefined();
  });

  it("the raw call has the hidden item", async () => {
    const view = described(await call("list", [list(10, 987654321)], [field(["items", 0])]));
    expect(view.raw[0]?.value).toContain("987654321");
  });

  it("is also set for an authorization node", async () => {
    const functions = { tokens: { intent: INTENT, auth: ["tokens", 0], fields: [field(["tokens", 0])] } };
    const node = { contract: APP, fn: "tokens", args: [i128(1), { vec: [addr(ALICE), addr(BOB), addr(BOB)] }] };
    const host = invokeOp({ contract: contract(99), fn: "host", args: [] }, [authEntry(credentials.v2(ALICE), invocationJson(node))]);
    const view = await readTransaction(envelope([host]), context(world(functions)));
    expect(described(invocationOf(view.operations[0]?.auth[0]?.root)).unshownItems).toBe(2);
  });
});
