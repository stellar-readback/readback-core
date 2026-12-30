import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export interface AccountMergeView {
  kind: "accountMerge";
  /** The account that closes. */
  closes: AccountRef;
  /** The account that gets all XLM of the closed account. */
  receives: AccountRef;
}

/** Explains a classic `accountMerge` operation. */
export function readAccountMerge(destination: xdr.MuxedAccount, source: xdr.MuxedAccount): OperationResult<AccountMergeView> {
  return {
    explained: true,
    operation: {
      kind: "accountMerge",
      closes: accountRef(source),
      receives: accountRef(destination),
    },
  };
}
