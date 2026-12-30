// Scaffold for CORE-16. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the explanation of `setOptions`. This operation can give another person control of the account.
// XDR: `SetOptionsOp` has nine settings. Each one can be null, which means "no change".

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { SignerKeyView } from "../signers.ts";
import type { Satisfies } from "../type-checks.ts";
import type { AccountRef, OperationResult } from "./shared.ts";

export type AccountFlag = "auth_required" | "auth_revocable" | "auth_immutable" | "auth_clawback_enabled";

/** The bit of each flag. A bit that is not in this list makes the operation raw. */
export interface AccountFlagBits {
  auth_required: 1;
  auth_revocable: 2;
  auth_immutable: 4;
  auth_clawback_enabled: 8;
}

/** One setting that changes. The names are the names in the XDR. The network permits a weight or a threshold from 0 to 255. */
export type AccountChange =
  | { setting: "inflationDest"; account: string }
  | { setting: "clearFlags" | "setFlags"; flags: AccountFlag[] }
  /** The weight of the key of the account itself. With 0, this key cannot sign alone or together with others. */
  | { setting: "masterWeight"; weight: number }
  | { setting: "lowThreshold" | "medThreshold" | "highThreshold"; weight: number }
  /** An empty text removes the domain. The text is untrusted, and it can have any bytes. Escape it as `rawValue` does. */
  | { setting: "homeDomain"; domain: string }
  /** The weight 0 removes the signer. */
  | { setting: "signer"; key: SignerKeyView; weight: number };

type SettingName = Exclude<keyof xdr.SetOptionsOp, keyof xdr.XdrValue>;
/** The type check fails if `AccountChange` does not have exactly the settings of the XDR. */
export type SettingNames = Satisfies<Record<SettingName, true>, Record<AccountChange["setting"], true>>
  & Satisfies<Record<AccountChange["setting"], true>, Record<SettingName, true>>;

export interface SetOptionsView {
  kind: "setOptions";
  account: AccountRef;
  /**
   * Only the settings that are not null, in the order of the XDR. It can be empty.
   *
   * Open question: core does not know the old values. A weight of 1 can be a change or the same value as now.
   * Must the text say this?
   */
  changes: AccountChange[];
}

/** Planned function. `source` is the account whose settings change. */
export type ReadSetOptions = (op: xdr.SetOptionsOp, source: xdr.MuxedAccount) => OperationResult<SetOptionsView>;
