import { bytesToHex } from "@noble/hashes/utils.js";
import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export interface ManageDataView {
  kind: "manageData";
  account: AccountRef;
  name: string;
  action: "set" | "delete";
  /** Null when deleting the entry. Text if all characters are valid UTF-8 and visible or a space, otherwise lowercase hex. */
  value: { encoding: "text" | "hex"; text: string } | null;
}

const utf8 = new TextDecoder("utf-8", { fatal: true });
/** Control, format (for example a change of the text direction), unassigned and line separator characters. A person cannot see them. */
const NOT_PRINTABLE = /[\p{C}\p{Zl}\p{Zp}]/u;

function formatDataValue(bytes: Uint8Array): { encoding: "text" | "hex"; text: string } {
  try {
    const text = utf8.decode(bytes);
    if (!NOT_PRINTABLE.test(text)) return { encoding: "text", text };
  } catch {
    // Non-UTF-8 bytes fall back to hex.
  }
  return { encoding: "hex", text: bytesToHex(bytes) };
}

/** Explains a classic `manageData` operation. Does not infer any application-specific purpose. */
export function readManageData(op: xdr.ManageDataOp, source: xdr.MuxedAccount): OperationResult<ManageDataView> {
  const name = op.dataName.toJson();
  if (op.dataValue === null) {
    return {
      explained: true,
      operation: { kind: "manageData", account: accountRef(source), name, action: "delete", value: null },
    };
  }
  const bytes = op.dataValue.toXdrObject();
  return {
    explained: true,
    operation: { kind: "manageData", account: accountRef(source), name, action: "set", value: formatDataValue(bytes) },
  };
}
