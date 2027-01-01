import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export interface BumpSequenceView {
  kind: "bumpSequence";
  account: AccountRef;
  /** Exact 64-bit sequence number as a base-10 string. */
  bumpTo: string;
}

/** Explains `bumpSequence`. Gives only the account and exact new sequence number. */
export function readBumpSequence(
  op: xdr.BumpSequenceOp, source: xdr.MuxedAccount,
): OperationResult<BumpSequenceView> {
  if (op.bumpTo < 0n) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "bumpSequence",
      account: accountRef(source),
      bumpTo: op.bumpTo.toString(),
    },
  };
}
