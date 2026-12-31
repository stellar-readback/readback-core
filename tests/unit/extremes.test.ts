// PRD R12 (CORE-35): the view says if an amount is 0 or the largest number
import { describe, expect, it } from "vitest";
import { readInvocation } from "../../src/index.ts";
import { world } from "../helpers/app.ts";
import { addr, ALICE, BOB, context, i128, type Json, TOKEN, val } from "../helpers/build.ts";
import { described } from "../helpers/expect.ts";
import { extremeOf } from "../../src/values.ts";

const I64_MAX = 9223372036854775807n;
const amountOf = async (amount: bigint): Promise<string | undefined> => described(await readInvocation(
  { contract: TOKEN, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(amount))] }, context(world()),
)).fields[0]?.extreme;

describe("an amount in a call", () => {
  it.each<[string, bigint, string | undefined]>([
    ["0", 0n, "zero"],
    ["1", 1n, undefined],
    ["the largest i128", 2n ** 127n - 1n, "largest"],
    ["one less than the largest i128", 2n ** 127n - 2n, undefined],
    ["the largest i64", I64_MAX, "largest"],
    ["one more than the largest i64", I64_MAX + 1n, undefined],
    ["the largest u64, which lending pools use for \"all\"", 2n ** 64n - 1n, "largest"],
    ["one less than the largest u64", 2n ** 64n - 2n, undefined],
  ])("%s", async (_name, amount, expected) => {
    expect(await amountOf(amount)).toBe(expected);
  });
});

it.each<[Json, string | undefined]>([
  [{ u32: 4294967295 }, "largest"], [{ i32: 2147483647 }, "largest"], [{ u32: 2147483647 }, undefined],
  [{ u64: "18446744073709551615" }, "largest"], [{ i64: String(I64_MAX) }, "largest"],
  [{ u128: "340282366920938463463374607431768211455" }, "largest"], [{ i128: "-1" }, undefined], [{ symbol: "x" }, undefined],
])("each type of number: %j", (value, expected) => {
  expect(extremeOf(val(value)).extreme).toBe(expected);
});
