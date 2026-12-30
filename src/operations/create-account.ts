// Scaffold for CORE-15. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the explanation of `createAccount`.
// XDR: `CreateAccountOp` has `destination` (never muxed) and `startingBalance`, always in XLM.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { AccountRef, ClassicAmount, OperationResult } from "./shared.ts";

export interface CreateAccountView {
  kind: "createAccount";
  /** The account that pays the first balance. */
  from: AccountRef;
  /** The G address of the new account. */
  newAccount: string;
  /** The asset is always native. The amount can be 0, if another account pays the reserve. */
  startingBalance: ClassicAmount;
}

/** Planned function. `source` is the account that pays. */
export type ReadCreateAccount = (op: xdr.CreateAccountOp, source: xdr.MuxedAccount) => OperationResult<CreateAccountView>;
