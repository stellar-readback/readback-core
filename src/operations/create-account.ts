import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, classicAmount, type ClassicAmount, type OperationResult } from "./shared.ts";

export interface CreateAccountView {
  kind: "createAccount";
  /** The account that pays the first balance. */
  from: AccountRef;
  /** The G address of the new account. */
  newAccount: string;
  /** The asset is always native. The amount can be 0, if another account pays the reserve. */
  startingBalance: ClassicAmount;
}

/** Explains a classic `createAccount` operation. */
export function readCreateAccount(op: xdr.CreateAccountOp, source: xdr.MuxedAccount): OperationResult<CreateAccountView> {
  return {
    explained: true,
    operation: {
      kind: "createAccount",
      from: accountRef(source),
      newAccount: String(op.destination.toJson()),
      startingBalance: classicAmount(op.startingBalance, { kind: "native" }),
    },
  };
}
