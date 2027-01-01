import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, assetView, type AssetView, classicAmount, type ClassicAmount, type OperationResult } from "./shared.ts";

export type TrustLineFlag = "authorized" | "authorized_to_maintain_liabilities" | "trustline_clawback_enabled";

const KNOWN_TRUSTLINE_FLAGS: [number, TrustLineFlag][] = [
  [1, "authorized"],
  [2, "authorized_to_maintain_liabilities"],
  [4, "trustline_clawback_enabled"],
];
const ALL_KNOWN_TRUSTLINE_BITS = 1 | 2 | 4;

function readTrustLineFlags(mask: number): TrustLineFlag[] | null {
  if (!Number.isInteger(mask) || mask < 0 || (mask & ~ALL_KNOWN_TRUSTLINE_BITS) !== 0) return null;
  return KNOWN_TRUSTLINE_FLAGS.filter(([bit]) => (mask & bit) !== 0).map(([, name]) => name);
}

export interface SetTrustLineFlagsView {
  kind: "setTrustLineFlags";
  issuer: AccountRef;
  trustor: string;
  asset: AssetView;
  setFlags: TrustLineFlag[];
  clearFlags: TrustLineFlag[];
}

export interface ClawbackView {
  kind: "clawback";
  issuer: AccountRef;
  from: AccountRef;
  amount: ClassicAmount;
}

/** Explains `setTrustLineFlags`. Fails closed if any unknown flag bit is set. */
export function readSetTrustLineFlags(
  op: xdr.SetTrustLineFlagsOp, source: xdr.MuxedAccount,
): OperationResult<SetTrustLineFlagsView> {
  const setFlags = readTrustLineFlags(op.setFlags);
  const clearFlags = readTrustLineFlags(op.clearFlags);
  if (!setFlags || !clearFlags) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "setTrustLineFlags",
      issuer: accountRef(source),
      trustor: String(op.trustor.toJson()),
      asset: assetView(op.asset),
      setFlags,
      clearFlags,
    },
  };
}

/** Explains `clawback`. Fails closed on non-positive amounts. */
export function readClawback(
  op: xdr.ClawbackOp, source: xdr.MuxedAccount,
): OperationResult<ClawbackView> {
  if (op.amount <= 0n) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "clawback",
      issuer: accountRef(source),
      from: accountRef(op.from),
      amount: classicAmount(op.amount, assetView(op.asset)),
    },
  };
}
