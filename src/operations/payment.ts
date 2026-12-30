import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, assetView, classicAmount, type ClassicAmount, type OperationResult } from "./shared.ts";

export interface PaymentView {
  kind: "payment";
  /** The source of the operation if it is set. If not, the source of the transaction, also in a fee-bump transaction. */
  from: AccountRef;
  to: AccountRef;
  amount: ClassicAmount;
}

/** Explains a classic `payment` operation. */
export function readPayment(op: xdr.PaymentOp, source: xdr.MuxedAccount): OperationResult<PaymentView> {
  return {
    explained: true,
    operation: {
      kind: "payment",
      from: accountRef(source),
      to: accountRef(op.destination),
      amount: classicAmount(op.amount, assetView(op.asset)),
    },
  };
}
