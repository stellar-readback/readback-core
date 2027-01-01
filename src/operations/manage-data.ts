import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export interface ManageDataView {
  kind: "manageData";
  account: AccountRef;
  name: string;
  action: "set" | "delete";
  /** Null when deleting the entry. Text if all bytes are valid printable UTF-8, otherwise lowercase hex. */
  value: { encoding: "text" | "hex"; text: string } | null;
}

const utf8 = new TextDecoder("utf-8", { fatal: true });
// Reject ASCII control chars (0x00-0x1f, 0x7f) and C1 control chars (0x80-0x9f).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;

function formatDataValue(bytes: Uint8Array): { encoding: "text" | "hex"; text: string } {
  try {
    const text = utf8.decode(bytes);
    if (!CONTROL_CHARS.test(text)) return { encoding: "text", text };
  } catch {
    // Non-UTF-8 bytes fall back to hex.
  }
  return { encoding: "hex", text: Buffer.from(bytes).toString("hex") };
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
