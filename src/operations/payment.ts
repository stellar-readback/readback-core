// Scaffold for CORE-15. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the explanation of `payment`.
// XDR: `PaymentOp` has `destination` (can be muxed), `asset` and `amount`.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { AccountRef, ClassicAmount, OperationResult } from "./shared.ts";

export interface PaymentView {
  kind: "payment";
  /** The source of the operation if it is set. If not, the source of the transaction, also in a fee-bump transaction. */
  from: AccountRef;
  to: AccountRef;
  amount: ClassicAmount;
}

/** Planned function. `source` is the account that pays. */
export type ReadPayment = (op: xdr.PaymentOp, source: xdr.MuxedAccount) => OperationResult<PaymentView>;
