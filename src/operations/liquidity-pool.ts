import type * as xdr from "@stellar/stellar-sdk/xdr";
import { formatAmount } from "../formats.ts";
import { SAC_DECIMALS } from "../sac.ts";
import { offerPrice, type OfferPrice } from "./offer.ts";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

/** Exact stroop amount for an unnamed pool asset ("first asset", "second asset", or pool shares). */
export interface PoolAssetAmount {
  units: string;
  formatted: string;
  /** Which asset in the pool this amount refers to; the operation does not name the token. */
  assetLabel: "first asset" | "second asset" | "pool shares";
}

export interface LiquidityPoolDepositView {
  kind: "liquidityPoolDeposit";
  account: AccountRef;
  poolId: string;
  maxFirstAsset: PoolAssetAmount;
  maxSecondAsset: PoolAssetAmount;
  minPrice: OfferPrice;
  maxPrice: OfferPrice;
}

export interface LiquidityPoolWithdrawView {
  kind: "liquidityPoolWithdraw";
  account: AccountRef;
  poolId: string;
  shares: PoolAssetAmount;
  minFirstAsset: PoolAssetAmount;
  minSecondAsset: PoolAssetAmount;
}

function poolAmount(units: bigint, assetLabel: PoolAssetAmount["assetLabel"]): PoolAssetAmount {
  return { units: units.toString(), formatted: formatAmount(units, SAC_DECIMALS), assetLabel };
}

/** Explains `liquidityPoolDeposit`. Fails closed on negative amounts or invalid price fractions (including denominator 0). */
export function readLiquidityPoolDeposit(
  op: xdr.LiquidityPoolDepositOp, source: xdr.MuxedAccount,
): OperationResult<LiquidityPoolDepositView> {
  const minPrice = offerPrice(op.minPrice);
  const maxPrice = offerPrice(op.maxPrice);
  if (op.maxAmountA < 0n || op.maxAmountB < 0n || !minPrice || !maxPrice) {
    return { explained: false, reason: "unknown_value" };
  }
  return {
    explained: true,
    operation: {
      kind: "liquidityPoolDeposit",
      account: accountRef(source),
      poolId: op.liquidityPoolId.toXdr("hex"),
      maxFirstAsset: poolAmount(op.maxAmountA, "first asset"),
      maxSecondAsset: poolAmount(op.maxAmountB, "second asset"),
      minPrice,
      maxPrice,
    },
  };
}

/** Explains `liquidityPoolWithdraw`. Fails closed on non-positive shares or negative minimum amounts. */
export function readLiquidityPoolWithdraw(
  op: xdr.LiquidityPoolWithdrawOp, source: xdr.MuxedAccount,
): OperationResult<LiquidityPoolWithdrawView> {
  if (op.amount <= 0n || op.minAmountA < 0n || op.minAmountB < 0n) {
    return { explained: false, reason: "unknown_value" };
  }
  return {
    explained: true,
    operation: {
      kind: "liquidityPoolWithdraw",
      account: accountRef(source),
      poolId: op.liquidityPoolId.toXdr("hex"),
      shares: poolAmount(op.amount, "pool shares"),
      minFirstAsset: poolAmount(op.minAmountA, "first asset"),
      minSecondAsset: poolAmount(op.minAmountB, "second asset"),
    },
  };
}
