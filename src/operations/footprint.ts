import type * as xdr from "@stellar/stellar-sdk/xdr";
import { accountRef, type AccountRef, type OperationResult } from "./shared.ts";

export interface ExtendFootprintTtlView {
  kind: "extendFootprintTtl";
  account: AccountRef;
  /** Number of ledgers to extend to. Never converted to an exact date. */
  extendTo: number;
  entryCount: number;
  contractIds: string[];
}

export interface RestoreFootprintView {
  kind: "restoreFootprint";
  account: AccountRef;
  entryCount: number;
  contractIds: string[];
}

function readFootprintSummary(sorobanData: xdr.SorobanTransactionData): { entryCount: number; contractIds: string[] } {
  const { readOnly, readWrite } = sorobanData.resources.footprint;
  const all = [...readOnly, ...readWrite];
  const contracts = new Set<string>();
  for (const key of all) {
    if (key.type === "contractData") {
      contracts.add(String(key.contractData.contract.toJson()));
    }
  }
  return { entryCount: all.length, contractIds: [...contracts] };
}

/** Explains `extendFootprintTtl` using the transaction's Soroban footprint. Returns null when Soroban data is absent. */
export function readExtendFootprintTtl(
  op: xdr.ExtendFootprintTtlOp, source: xdr.MuxedAccount, sorobanData: xdr.SorobanTransactionData | null,
): OperationResult<ExtendFootprintTtlView> | null {
  if (!sorobanData) return null;
  const summary = readFootprintSummary(sorobanData);
  return {
    explained: true,
    operation: {
      kind: "extendFootprintTtl",
      account: accountRef(source),
      extendTo: op.extendTo,
      ...summary,
    },
  };
}

/** Explains `restoreFootprint` using the transaction's Soroban footprint. Returns null when Soroban data is absent. */
export function readRestoreFootprint(
  source: xdr.MuxedAccount, sorobanData: xdr.SorobanTransactionData | null,
): OperationResult<RestoreFootprintView> | null {
  if (!sorobanData) return null;
  const summary = readFootprintSummary(sorobanData);
  return {
    explained: true,
    operation: {
      kind: "restoreFootprint",
      account: accountRef(source),
      ...summary,
    },
  };
}
