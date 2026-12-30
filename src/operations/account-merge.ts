// Scaffold for CORE-16. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the explanation of `accountMerge`. This operation closes the account and sends all its XLM away.
// XDR: the body has only the destination, which can be muxed. There is no amount, so do not show one.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { AccountRef, OperationResult } from "./shared.ts";

export interface AccountMergeView {
  kind: "accountMerge";
  /** The account that closes. */
  closes: AccountRef;
  /** The account that gets all XLM of the closed account. */
  receives: AccountRef;
}

/** Planned function. `source` is the account that closes. */
export type ReadAccountMerge = (destination: xdr.MuxedAccount, source: xdr.MuxedAccount) => OperationResult<AccountMergeView>;
