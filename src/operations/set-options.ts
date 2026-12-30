import type * as xdr from "@stellar/stellar-sdk/xdr";
import { readSignerKey, type SignerKeyView } from "../signers.ts";
import type { Satisfies } from "../type-checks.ts";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export type AccountFlag = "auth_required" | "auth_revocable" | "auth_immutable" | "auth_clawback_enabled";

/** The bit of each flag. A bit that is not in this list makes the operation raw. */
export interface AccountFlagBits {
  auth_required: 1;
  auth_revocable: 2;
  auth_immutable: 4;
  auth_clawback_enabled: 8;
}

const KNOWN_FLAGS: [number, AccountFlag][] = [
  [1, "auth_required"],
  [2, "auth_revocable"],
  [4, "auth_immutable"],
  [8, "auth_clawback_enabled"],
];
const ALL_KNOWN_FLAG_BITS = 1 | 2 | 4 | 8;

function readFlags(mask: number): AccountFlag[] | null {
  if (!Number.isInteger(mask) || mask < 0 || (mask & ~ALL_KNOWN_FLAG_BITS) !== 0) return null;
  return KNOWN_FLAGS.filter(([bit]) => (mask & bit) !== 0).map(([, name]) => name);
}

/** One setting that changes. The names are the names in the XDR. */
export type AccountChange =
  | { setting: "inflationDest"; account: string }
  | { setting: "clearFlags" | "setFlags"; flags: AccountFlag[] }
  /** The weight of the key of the account itself. With 0, this key cannot sign alone or together with others. */
  | { setting: "masterWeight"; weight: number }
  | { setting: "lowThreshold" | "medThreshold" | "highThreshold"; weight: number }
  /** An empty text removes the domain. Control characters and invalid UTF-8 bytes are escaped via SEP-51. */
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
  /** Only the settings that are not null, in the order of the XDR. It can be empty. */
  changes: AccountChange[];
}

/** Explains a classic `setOptions` operation. Fails closed on unknown flag bits. */
export function readSetOptions(op: xdr.SetOptionsOp, source: xdr.MuxedAccount): OperationResult<SetOptionsView> {
  const changes: AccountChange[] = [];
  if (op.inflationDest !== null) {
    changes.push({ setting: "inflationDest", account: String(op.inflationDest.toJson()) });
  }
  if (op.clearFlags !== null) {
    const flags = readFlags(op.clearFlags);
    if (!flags) return { explained: false, reason: "unknown_value" };
    changes.push({ setting: "clearFlags", flags });
  }
  if (op.setFlags !== null) {
    const flags = readFlags(op.setFlags);
    if (!flags) return { explained: false, reason: "unknown_value" };
    changes.push({ setting: "setFlags", flags });
  }
  if (op.masterWeight !== null) {
    changes.push({ setting: "masterWeight", weight: op.masterWeight });
  }
  if (op.lowThreshold !== null) {
    changes.push({ setting: "lowThreshold", weight: op.lowThreshold });
  }
  if (op.medThreshold !== null) {
    changes.push({ setting: "medThreshold", weight: op.medThreshold });
  }
  if (op.highThreshold !== null) {
    changes.push({ setting: "highThreshold", weight: op.highThreshold });
  }
  if (op.homeDomain !== null) {
    changes.push({ setting: "homeDomain", domain: op.homeDomain.toJson() });
  }
  if (op.signer !== null) {
    changes.push({ setting: "signer", key: readSignerKey(op.signer.key), weight: op.signer.weight });
  }
  return {
    explained: true,
    operation: {
      kind: "setOptions",
      account: accountRef(source),
      changes,
    },
  };
}
