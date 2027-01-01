// Tests liquidityPoolDeposit and liquidityPoolWithdraw (readback-core issue #22).
import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json } from "../../helpers/build.ts";

const POOL_HEX = "33".repeat(32);
const POOL = StrKey.encodeLiquidityPool(Buffer.alloc(32, 0x33));

describe("liquidity pool operations (#22)", () => {
  it("explains liquidityPoolDeposit with unnamed first/second asset and exact price fractions", async () => {
    const op: Json = {
      source_account: null,
      body: {
        liquidity_pool_deposit: {
          liquidity_pool_id: POOL,
          max_amount_a: "10000000",
          max_amount_b: "25000000",
          min_price: { n: 1, d: 3 },
          max_price: { n: 1, d: 2 },
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    const exp = view.operations[0]?.explanation;
    expect(exp?.kind).toBe("liquidityPoolDeposit");
    if (exp?.kind === "liquidityPoolDeposit") {
      expect(exp.poolId).toBe(POOL_HEX);
      expect(exp.maxFirstAsset).toEqual({ units: "10000000", formatted: "1", assetLabel: "first asset" });
      expect(exp.maxSecondAsset).toEqual({ units: "25000000", formatted: "2.5", assetLabel: "second asset" });
      expect(exp.minPrice.n).toBe(1);
      expect(exp.minPrice.d).toBe(3);
      expect(exp.maxPrice).toEqual({ n: 1, d: 2, formatted: "0.5", exact: true });
    }
  });

  it("falls back to raw when a price denominator is 0", async () => {
    const op: Json = {
      source_account: null,
      body: {
        liquidity_pool_deposit: {
          liquidity_pool_id: POOL,
          max_amount_a: "10000000",
          max_amount_b: "25000000",
          min_price: { n: 1, d: 0 },
          max_price: { n: 1, d: 2 },
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
  });

  it("explains liquidityPoolWithdraw with pool shares and minimum amounts", async () => {
    const op: Json = {
      source_account: null,
      body: {
        liquidity_pool_withdraw: {
          liquidity_pool_id: POOL,
          amount: "50000000",
          min_amount_a: "10000000",
          min_amount_b: "20000000",
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "liquidityPoolWithdraw",
      account: { address: ALICE, account: ALICE },
      poolId: POOL_HEX,
      shares: { units: "50000000", formatted: "5", assetLabel: "pool shares" },
      minFirstAsset: { units: "10000000", formatted: "1", assetLabel: "first asset" },
      minSecondAsset: { units: "20000000", formatted: "2", assetLabel: "second asset" },
    });
  });
});
