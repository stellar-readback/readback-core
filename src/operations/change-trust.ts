import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type * as xdr from "@stellar/stellar-sdk/xdr";
import { formatAmount } from "../formats.ts";
import { SAC_DECIMALS } from "../sac.ts";
import { accountRef, type AccountRef, assetView, type AssetView, type OperationResult } from "./shared.ts";

const MAX_I64 = 9223372036854775807n;

/** What the account agrees to hold. */
export type TrustLineView =
  | { kind: "asset"; asset: Extract<AssetView, { kind: "issued" }> }
  | {
      kind: "pool_share";
      assets: [AssetView, AssetView];
      /** In 0.01 percent (basis points). */
      feeBasisPoints: number;
      /** SHA-256 hex ID of the XDR-encoded `LiquidityPoolParameters`. */
      poolId: string;
    };

/** The limit in the XDR is a signed 64-bit integer. */
export type TrustLimit =
  /** 0 removes the trustline. */
  | { kind: "remove" }
  /** 9223372036854775807, the largest value. Wallets use it for "no limit". */
  | { kind: "maximum" }
  /** Exact stroops string and formatted 7-decimal string. */
  | { kind: "units"; units: string; formatted: string };

export interface ChangeTrustView {
  kind: "changeTrust";
  account: AccountRef;
  line: TrustLineView;
  limit: TrustLimit;
}

function readTrustLine(line: xdr.ChangeTrustAsset): TrustLineView | null {
  switch (line.type) {
    case "assetTypeNative":
      return null;
    case "assetTypeCreditAlphanum4":
      return {
        kind: "asset",
        asset: {
          kind: "issued",
          code: String(line.alphaNum4.assetCode.toJson()),
          issuer: String(line.alphaNum4.issuer.toJson()),
        },
      };
    case "assetTypeCreditAlphanum12":
      return {
        kind: "asset",
        asset: {
          kind: "issued",
          code: String(line.alphaNum12.assetCode.toJson()),
          issuer: String(line.alphaNum12.issuer.toJson()),
        },
      };
    case "assetTypePoolShare": {
      const pool = line.liquidityPool;
      const cp = pool.constantProduct;
      return {
        kind: "pool_share",
        assets: [assetView(cp.assetA), assetView(cp.assetB)],
        feeBasisPoints: cp.fee,
        poolId: bytesToHex(sha256(pool.toXdr())),
      };
    }
  }
}

function readTrustLimit(limit: bigint): TrustLimit | null {
  if (limit < 0n) return null;
  if (limit === 0n) return { kind: "remove" };
  if (limit === MAX_I64) return { kind: "maximum" };
  return { kind: "units", units: limit.toString(), formatted: formatAmount(limit, SAC_DECIMALS) };
}

/** Explains a classic `changeTrust` operation. Fails closed for native asset or negative limit. */
export function readChangeTrust(op: xdr.ChangeTrustOp, source: xdr.MuxedAccount): OperationResult<ChangeTrustView> {
  const line = readTrustLine(op.line);
  const limit = readTrustLimit(op.limit);
  if (!line || !limit) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "changeTrust",
      account: accountRef(source),
      line,
      limit,
    },
  };
}
