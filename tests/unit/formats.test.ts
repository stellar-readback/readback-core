// SEP 3.1 to 3.4 and SPEC section 4 (formats)
import { describe, expect, it } from "vitest";
import { formatAmount, formatDuration, formatPercent, formatTimestamp } from "../../src/index.ts";

const I128_MIN = -(2n ** 127n);
const I128_MAX = 2n ** 127n - 1n;
const U128_MAX = 2n ** 128n - 1n;

/** Reads a decimal string back to an integer scaled by 10^decimals. */
function unscale(text: string, decimals: number): bigint {
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d*[1-9]))?$/.exec(text);
  if (!match) throw new Error(`not a canonical decimal number: ${text}`);
  const fraction = match[3] ?? "";
  if (fraction.length > decimals) throw new Error(`too many decimals: ${text}`);
  const value = BigInt((match[2] ?? "") + fraction.padEnd(decimals, "0"));
  return match[1] ? -value : value;
}

describe("formatAmount", () => {
  it.each<[bigint, number, string]>([
    [0n, 0, "0"],
    [0n, 7, "0"],
    [0n, 38, "0"],
    [100n, 0, "100"],
    [1_000_000_000n, 7, "100"],
    [1_000_000_000n, 0, "1000000000"],
    [27_796_236n, 7, "2.7796236"],
    [1n, 7, "0.0000001"],
    [10n, 7, "0.000001"],
    [-1n, 7, "-0.0000001"],
    [-25_000_000n, 7, "-2.5"],
    [-5n, 0, "-5"],
    [I128_MIN, 0, "-170141183460469231731687303715884105728"],
    [I128_MIN, 7, "-17014118346046923173168730371588.4105728"],
    [I128_MAX, 18, "170141183460469231731.687303715884105727"],
    [U128_MAX, 0, "340282366920938463463374607431768211455"],
    [U128_MAX, 38, "3.40282366920938463463374607431768211455"],
    [1n, 38, `0.${"0".repeat(37)}1`],
    [-(10n ** 38n), 38, "-1"],
    [9_007_199_254_740_993n, 0, "9007199254740993"], // 2^53 + 1 is lost by a number
  ])("%d with %d decimals is %s", (value, decimals, expected) => {
    expect(formatAmount(value, decimals)).toBe(expected);
  });

  it("is exact for every scale from 0 to 38", () => {
    const values = [0n, 1n, -1n, 10n, 99n, 1_000_000n, 123_456_789_012_345_678_901n, I128_MIN, I128_MAX, U128_MAX];
    for (let decimals = 0; decimals <= 38; decimals++) {
      for (const value of values) expect(unscale(formatAmount(value, decimals), decimals)).toBe(value);
    }
  });
});

describe("formatPercent", () => {
  it.each<[bigint, number, string]>([
    [30n, 4, "0.3%"],
    [1_250_000n, 7, "12.5%"],
    [0n, 0, "0%"],
    [0n, 38, "0%"],
    [1n, 0, "100%"],
    [1n, 1, "10%"],
    [1n, 2, "1%"],
    [1n, 3, "0.1%"],
    [-30n, 4, "-0.3%"],
    [10_000n, 4, "100%"],
    [1n, 38, `0.${"0".repeat(35)}1%`],
    [U128_MAX, 0, "34028236692093846346337460743176821145500%"],
    [I128_MIN, 38, "-170.141183460469231731687303715884105728%"],
  ])("%d with %d decimals is %s", (value, decimals, expected) => {
    expect(formatPercent(value, decimals)).toBe(expected);
  });
});

describe("formatTimestamp", () => {
  it.each<[bigint, string]>([
    [0n, "1970-01-01T00:00:00Z"],
    [951_782_400n, "2000-02-29T00:00:00Z"],
    [1_795_442_400n, "2026-11-23T14:00:00Z"],
    [253_402_300_799n, "9999-12-31T23:59:59Z"],
  ])("%d is %s", (value, expected) => {
    expect(formatTimestamp(value)).toBe(expected);
  });

  it.each([253_402_300_800n, 1_795_442_400_000n, 2n ** 64n - 1n])("%d has no date", (value) => {
    expect(formatTimestamp(value)).toBeNull();
  });
});

describe("formatDuration", () => {
  it.each<[bigint, string]>([
    [0n, "0s"],
    [1n, "1s"],
    [59n, "59s"],
    [60n, "1m"],
    [3_600n, "1h"],
    [3_601n, "1h 1s"],
    [5_400n, "1h 30m"],
    [86_399n, "23h 59m 59s"],
    [86_400n, "1d"],
    [90_061n, "1d 1h 1m 1s"],
    [2_592_000n, "30d"],
    [31_536_000n, "365d"],
    [2n ** 64n - 1n, "213503982334601d 7h 15s"],
  ])("%d seconds is %s", (value, expected) => {
    expect(formatDuration(value)).toBe(expected);
  });
});
