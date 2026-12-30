import type * as xdr from "@stellar/stellar-sdk/xdr";
import { type AccountMergeView, readAccountMerge } from "./account-merge.ts";
import { type ChangeTrustView, readChangeTrust } from "./change-trust.ts";
import { type CreateAccountView, readCreateAccount } from "./create-account.ts";
import { type PaymentView, readPayment } from "./payment.ts";
import { readSetOptions, type SetOptionsView } from "./set-options.ts";
import type { OperationResult } from "./shared.ts";
import type { Satisfies } from "../type-checks.ts";

export type { AccountMergeView } from "./account-merge.ts";
export type { ChangeTrustView, TrustLimit, TrustLineView } from "./change-trust.ts";
export type { CreateAccountView } from "./create-account.ts";
export type { PaymentView } from "./payment.ts";
export type { AccountChange, AccountFlag, AccountFlagBits, SetOptionsView } from "./set-options.ts";
export type { AccountRef, AssetView, ClassicAmount, OperationReason, OperationResult } from "./shared.ts";

/** `kind` is the same text as `OperationView.type`. */
export type ExplainedOperation = PaymentView | CreateAccountView | ChangeTrustView | SetOptionsView | AccountMergeView;

/** The type check fails if a `kind` is not a name of an operation in the XDR. */
export type ExplainedOperationName = Satisfies<xdr.OperationBodyVariantName, ExplainedOperation["kind"]>;

/**
 * Explains a supported classic operation, or returns null when this version has no reader for the operation type.
 * `source` is the operation source if set, otherwise the transaction source.
 */
export function explainOperation(
  body: xdr.OperationBody, source: xdr.MuxedAccount,
): OperationResult<ExplainedOperation> | null {
  switch (body.type) {
    case "payment":
      return readPayment(body.paymentOp, source);
    case "createAccount":
      return readCreateAccount(body.createAccountOp, source);
    case "changeTrust":
      return readChangeTrust(body.changeTrustOp, source);
    case "setOptions":
      return readSetOptions(body.setOptionsOp, source);
    case "accountMerge":
      return readAccountMerge(body.destination, source);
    default:
      return null;
  }
}
