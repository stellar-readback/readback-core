// Scaffold for CORE-15 and CORE-16. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the list of explained operations, and the one function that `src/read.ts` will call.
// This is a draft for the discussion in https://github.com/stellar-readback/readback-core/issues/1. It is not a decision.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { AccountMergeView } from "./account-merge.ts";
import type { ChangeTrustView } from "./change-trust.ts";
import type { CreateAccountView } from "./create-account.ts";
import type { PaymentView } from "./payment.ts";
import type { SetOptionsView } from "./set-options.ts";
import type { OperationResult } from "./shared.ts";
import type { Satisfies } from "../type-checks.ts";

/** `kind` is the same text as `OperationView.type`. */
export type ExplainedOperation = PaymentView | CreateAccountView | ChangeTrustView | SetOptionsView | AccountMergeView;

/** The type check fails if a `kind` is not a name of an operation in the XDR. */
export type ExplainedOperationName = Satisfies<xdr.OperationBodyVariantName, ExplainedOperation["kind"]>;

/**
 * Planned function. It gives null for an operation that has no reader. The result is then the same as now: a note
 * and the raw contents. `source` is the source of the operation if it is set. If not, the source of the transaction.
 *
 * Open questions for `OperationView`:
 * - Is the new key `explanation?: ExplainedOperation`, or does each operation get its own key?
 * - `raw` must stay for an explained operation, but its comment now says "that Readback does not explain".
 * - Who makes the sentence: a phrase pack with new keys, or each app?
 */
export type ReadOperation = (body: xdr.OperationBody, source: xdr.MuxedAccount) => OperationResult<ExplainedOperation> | null;
