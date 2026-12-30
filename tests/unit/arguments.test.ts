// SEP 4.4: the argument check, and the values of each format in a call
import { describe, expect, it } from "vitest";
import { call, field, LABEL, SECRETS } from "../helpers/app.ts";
import { account, addr, ALICE, BOB, contract, i128, type Json, muxedAccount, struct, TOKEN, u64 } from "../helpers/build.ts";
import { described, expectRaw } from "../helpers/expect.ts";

const AMOUNT = { format: "amount", token: { self: true } };
const values = async (name: string, args: Json[], fields: Json[]): Promise<string[]> =>
  described(await call(name, args, fields)).fields.map((line) => line.value);

describe("argument count", () => {
  it.each<[string, Json[]]>([["none", []], ["one too few", [addr(ALICE), addr(TOKEN)]], ["one too many", [addr(ALICE), addr(TOKEN), i128(1), i128(2)]]])(
    "%s", async (_name, args) => {
      const view = await call("pay", args, [field(["user"])]);
      expectRaw(view, "argument_mismatch", SECRETS);
      expect(view.raw).toHaveLength(args.length); // no argument is hidden, also not the extra one
    },
  );
});

describe("the ScVal type of a field", () => {
  const good: [string, Json][] = [
    ["u32", { u32: 1 }], ["i32", { i32: -1 }], ["u64", u64(1)], ["i64", { i64: "-1" }], ["u128", { u128: "1" }], ["i128", i128(-1)],
    ["timepoint", { timepoint: "1" }], ["duration", { duration: "1" }], ["bool", { bool: true }], ["address", addr(ALICE)],
    ["muxed_address", addr(muxedAccount(2, 9n))],
  ];

  it.each(good)("%s accepts its own type only", async (type, value) => {
    described(await call(`take_${type}`, [value], [field(["arg"])]));
    for (const [other, wrong] of [...good, ["void", "void"], ["string", { string: "1" }], ["vec", { vec: [value] }]] as [string, Json][]) {
      if (other === type || (type === "muxed_address" && other === "address")) continue;
      expectRaw(await call(`take_${type}`, [wrong], [field(["arg"])]), "argument_mismatch", SECRETS);
    }
  });

  it("address and muxed_address accept accounts and contracts", async () => {
    for (const type of ["address", "muxed_address"]) {
      for (const value of [ALICE, contract(7)]) expect(await values(`take_${type}`, [addr(value)], [field(["arg"])])).toEqual([value]);
    }
  });

  it("shows the full muxed address with its ID", async () => {
    const muxed = muxedAccount(2, 18446744073709551615n);
    expect(await values("take_muxed_address", [addr(muxed)], [field(["arg"])])).toEqual([muxed]);
  });

  it("a type with no required form is not checked", async () => {
    described(await call("take_string", [{ u32: 1 }], [field(["arg"])]));
  });

  it("an argument that no path reaches is not checked", async () => {
    described(await call("pay", ["void", "void", i128(1)], [field(["amount"])]));
  });
});

describe("vectors", () => {
  const items = { vec: [i128(10), i128(20), i128(30)] };

  it("counts positive and negative indexes", async () => {
    const fields = [0, 2, -1, -3].map((index) => field(["items", index]));
    expect(await values("list", [items], fields)).toEqual(["10", "30", "30", "10"]);
  });

  it.each([3, 2147483647, -4, -2147483648])("omits the field at index %d of 3", async (index) => {
    const view = described(await call("list", [items], [field(["items", 0]), field(["items", index])]));
    expect(view.fields.map((line) => line.value)).toEqual(["10"]);
    expect(view.omitted).toBe(1);
  });

  it("omits a field of an empty vector", async () => {
    expect(await values("list", [{ vec: [] }], [field(["items", 0]), field(["items", -1])])).toEqual([]);
  });

  it("does not follow the token path of an omitted field", async () => {
    const step = (n: number): Json => field(["steps", n, 1], { format: "amount", token: { path: ["steps", n, 0] } });
    const view = described(await call("chain", [{ vec: [{ vec: [addr(TOKEN), i128(5)] }] }], [step(0), step(1)]));
    expect(view.fields).toHaveLength(1);
  });

  it.each<[string, Json]>([["not a vector", i128(1)], ["a map", struct({ a: i128(1) })], ["void", "void"]])("%s is a failure", async (_name, value) => {
    expectRaw(await call("list", [value], [field(["items", 0])]), "argument_mismatch", SECRETS);
  });
});

describe("tuples and tuple structs", () => {
  it("reads the elements by position", async () => {
    const pair = { vec: [addr(BOB), i128(7)] };
    expect(await values("pair", [pair], [field(["pair", 0]), field(["pair", -1])])).toEqual([BOB, "7"]);
    expect(await values("chain", [{ vec: [pair] }], [field(["steps", -1, 1])])).toEqual(["7"]);
  });

  it.each([1, 3])("a length of %d in place of 2 is a failure", async (length) => {
    const pair = { vec: [addr(BOB), i128(7), i128(8)].slice(0, length) };
    expectRaw(await call("pair", [pair], [field(["pair", 0])]), "argument_mismatch", SECRETS);
    expectRaw(await call("chain", [{ vec: [pair] }], [field(["steps", 0, 0])]), "argument_mismatch", SECRETS);
  });
});

describe("structs", () => {
  const order = { amount: i128(5000), asset: addr(TOKEN) };

  it("reads members by name", async () => {
    expect(await values("order", [struct({ ...order, expires: u64(9) })], [field(["order", "amount"]), field(["order", "asset"])]))
      .toEqual(["5000", TOKEN]);
  });

  it("an omitted option member is void, and the call stays described (CAP-86)", async () => {
    const view = described(await call("order", [struct(order)], [field(["order", "amount"]), field(["order", "expires"])]));
    expect(view.fields).toHaveLength(2);
    expect(view.fields[1]?.value).toMatch(/void/i);
  });

  it("an omitted member of another type is a failure", async () => {
    expectRaw(await call("order", [struct({ asset: addr(TOKEN) })], [field(["order", "amount"])]), "argument_mismatch", SECRETS);
  });

  it("an omitted member is a failure also when its type is not checked", async () => {
    const fields = [field(["memo", "text"])];
    described(await call("memo", [struct({ text: { string: "hi" } })], fields));
    expectRaw(await call("memo", [struct({})], fields), "argument_mismatch", SECRETS);
  });

  it("a member that occurs two times is not described with one of them", async () => {
    const twice = { map: [{ key: { symbol: "text" }, val: { string: "a" } }, { key: { symbol: "text" }, val: { string: "b" } }] };
    expect((await call("memo", [twice], [field(["memo", "text"])])).described).toBe(false);
  });

  it("a key that is not a symbol does not match", async () => {
    const map = { map: [{ key: { string: "amount" }, val: i128(1) }] };
    expectRaw(await call("order", [map], [field(["order", "amount"])]), "argument_mismatch", SECRETS);
  });

  it("a vector in place of a struct is a failure", async () => {
    expectRaw(await call("order", [{ vec: [i128(1)] }], [field(["order", "amount"])]), "argument_mismatch", SECRETS);
  });
});

describe("token paths and auth paths", () => {
  const pay = (token: string): Promise<unknown> =>
    call("pay", [addr(ALICE), addr(token), i128(1)], [field(["amount"], { format: "amount", token: { path: ["token"] } })]);

  it.each([["an account", account(9)], ["a muxed account", muxedAccount(9, 1n)]])("a token that is %s is a failure", async (_name, token) => {
    expectRaw(await pay(token) as never, "argument_mismatch", SECRETS);
  });

  it("a token index past the end is a failure, not an omitted field", async () => {
    const fields = [field(["amount"], { format: "amount", token: { path: ["tokens", 1] } })];
    expectRaw(await call("tokens", [i128(1), { vec: [addr(TOKEN)] }], fields), "argument_mismatch", SECRETS);
  });

  it("checks the auth path for the host call too", async () => {
    const args = (user: Json): Json[] => [user, addr(TOKEN), i128(1)];
    described(await call("pay", args(addr(contract(5))), [field(["amount"])], { auth: ["user"] }));
    expectRaw(await call("pay", args(addr(muxedAccount(1, 1n))), [field(["amount"])], { auth: ["user"] }), "argument_mismatch", SECRETS);
    expectRaw(await call("pay", args(i128(1)), [field(["amount"])], { auth: ["user"] }), "argument_mismatch", SECRETS);
    expectRaw(await call("tokens", [i128(1), { vec: [] }], [field(["amount"])], { auth: ["tokens", 0] }), "argument_mismatch", SECRETS);
  });
});

describe("values of the formats", () => {
  it.each<[string, string, Json, Record<string, Json>, string]>([
    ["timestamp of u64", "take_u64", u64(1_795_442_400), { format: "timestamp" }, "2026-11-23T14:00:00Z"],
    ["timestamp of timepoint", "take_timepoint", { timepoint: "0" }, { format: "timestamp" }, "1970-01-01T00:00:00Z"],
    ["last timestamp", "take_u64", u64(253_402_300_799), { format: "timestamp" }, "9999-12-31T23:59:59Z"],
    ["duration", "take_duration", { duration: "90061" }, { format: "duration" }, "1d 1h 1m 1s"],
    ["duration of u32", "take_u32", { u32: 0 }, { format: "duration" }, "0s"],
    ["percent", "take_i128", i128(-30), { format: "percent", decimals: 4 }, "-0.3%"],
    ["bool true", "take_bool", { bool: true }, { format: "bool", true: "Enabled", false: "Disabled" }, "Enabled"],
    ["bool false", "take_bool", { bool: false }, { format: "bool", true: "Enabled", false: "Disabled" }, "Disabled"],
    ["enum", "take_i32", { i32: -5 }, { format: "enum", values: { "-5": "Borrow", "5": "Repay" } }, "Borrow"],
    ["no format", "take_i128", i128(-(2n ** 127n)), {}, "-170141183460469231731687303715884105728"],
    ["no format, u128", "take_u128", { u128: String(2n ** 128n - 1n) }, {}, "340282366920938463463374607431768211455"],
    ["no format, u64", "take_u64", u64(2n ** 64n - 1n), {}, "18446744073709551615"],
  ])("%s", async (_name, fn, arg, format, expected) => {
    expect(described(await call(fn, [arg], [field(["arg"], format)])).fields).toMatchObject([{ label: LABEL, value: expected }]);
  });

  it("a timestamp above the limit is a failure", async () => {
    for (const value of [253_402_300_800n, 1_795_442_400_000n]) {
      expectRaw(await call("take_u64", [u64(value)], [field(["arg"], { format: "timestamp" })]), "bad_timestamp", SECRETS);
    }
  });

  it("an enum value with no entry is a failure", async () => {
    const phrase = { "1": "Canary phrase" };
    for (const value of [0, 2, 4294967295]) {
      expectRaw(await call("take_u32", [{ u32: value }], [field(["arg"], { format: "enum", values: phrase })]), "enum_unlisted", [...SECRETS, "Canary phrase"]);
    }
  });

  it("one failed field makes the full call raw", async () => {
    const view = await call("pay", [addr(ALICE), addr(TOKEN), u64(1)], [field(["user"]), field(["amount"], AMOUNT)]);
    expectRaw(view, "argument_mismatch", SECRETS);
  });
});
