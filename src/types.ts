import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { TransactionConditions } from "./conditions.ts";
import type { DelegateView } from "./delegates.ts";
import type { ExplainedOperation, OperationReason } from "./operations/index.ts";

/** The commit of the draft SEP "Contract Display Descriptors" that this package follows. */
export const SEP_COMMIT = "19e64bc5f3f48b5ee204181e1745c24640f58653";

export type PathStep = string | number;

export type TokenRef = { self: true } | { path: PathStep[] };

export type FormatName = "amount" | "timestamp" | "duration" | "percent" | "bool" | "enum";

export interface FieldDescriptor {
  path: PathStep[];
  label: string;
  format?: FormatName;
  token?: TokenRef;
  decimals?: number;
  true?: string;
  false?: string;
  values?: Record<string, string>;
}

export interface FunctionDescriptor {
  intent: string;
  auth?: PathStep[];
  fields?: FieldDescriptor[];
}

/**
 * A descriptor document. `parseDescriptor` checks the document itself. It does not check the
 * function descriptors, because one bad function must not reject the others (SEP 4.3).
 * Use `validateDescriptor` before you use a function descriptor.
 */
export interface DescriptorDocument {
  version: 1;
  wasm_hashes: string[];
  functions: Record<string, FunctionDescriptor>;
  [key: string]: unknown;
}

export interface Issue {
  code: string;
  message: string;
  path: (string | number)[];
}

export type ParseResult =
  | { ok: true; document: DescriptorDocument; hash: string }
  | { ok: false; errors: Issue[] };

export type ReasonCode =
  | "no_descriptor"
  | "invalid_descriptor"
  | "descriptor_source_failed"
  | "contract_unresolved"
  /** The network server gave an error or no answer. This says nothing about the contract. */
  | "contract_source_failed"
  | "state_changed_since"
  | "spec_missing"
  | "argument_mismatch"
  | "decimals_disagree"
  | "bad_symbol"
  | "bad_timestamp"
  | "enum_unlisted"
  | "asset_mismatch"
  | "sac_function_not_covered"
  | "no_auth_path"
  | "not_authorizer"
  | "legacy_root_not_described"
  | "legacy_preimage"
  | "unsupported_credentials"
  | "too_many_contracts";

export type ContractInfo =
  | { kind: "wasm"; wasmHash: string; spec: xdr.ScSpecEntry[] | null }
  /** `asset` is "native" or "CODE:ISSUER". Readback checks that it hashes to the contract ID. */
  | { kind: "stellar_asset"; asset: string }
  | { kind: "unresolved"; reason: ReasonCode };

export interface TokenMetadata {
  decimals: number | null;
  symbol: string | null;
  source: "curated" | "contract";
}

export interface Resolver {
  contract(id: string): Promise<ContractInfo>;
  /**
   * Optional batched lookup for many contract IDs at once. Leave out a contract that cannot be read:
   * Readback then calls `contract()` for it. Throw only if the full request failed.
   */
  contracts?(ids: string[]): Promise<Map<string, ContractInfo>>;
  /** Zero or more sources for one token. */
  token(id: string): Promise<TokenMetadata[]>;
}

export interface DescriptorSource {
  /** The raw JSON text of the label file for a Wasm hash, or null. */
  find(wasmHash: string): Promise<string | null>;
}

export interface ReadContext {
  networkPassphrase: string;
  resolver: Resolver;
  descriptors: DescriptorSource;
  /** Maximum distinct contracts resolved in one transaction or permission. Defaults to 200. */
  maxContracts?: number;
  /** Cancels in-flight reading when aborted, throwing ReadbackError with code "aborted". */
  signal?: AbortSignal;
}

export interface Line {
  label: string;
  value: string;
  /** The token name or scale came from the token contract itself. A contract can return anything. */
  unverified?: boolean;
  /** The amount is a raw integer, because the scale of the token is not known. */
  unscaled?: boolean;
  /** The token metadata request failed (network or RPC error), rather than returning no scale. */
  tokenFailed?: boolean;
  /** The contract ID of the token for an amount field. */
  tokenContract?: string;
  /** Only for an amount: it is 0, or the largest number of its type. An application can say so beside the value. */
  extreme?: "zero" | "largest";
}

export type InvocationView = {
  contract: string;
  functionName: string;
  raw: Line[];
  /** "XLM" for the native asset, or "CODE:ISSUER". Set only when the asset hashes to the contract ID. */
  assetLabel?: string;
} & (
  | {
      described: true;
      intent: string;
      fields: Line[];
      /** Parameters that no field shows, plus fields that point outside a list (SEP). */
      omitted: number;
      /** Set when a list in the call has items that no field shows, for example a sixth request when labels cover five. */
      unshownItems?: number;
      /** Set when a struct or tuple that a label enters has members that no path reaches. */
      unshownMembers?: number;
      /** Set when fields in the label file point outside a list; this subset of `omitted` is not a missing value. */
      outsideFields?: number;
      /** The address at the `auth` path of the rule, when the rule sets `auth`. */
      authAddress?: string;
    }
  | { described: false; reason: ReasonCode; reasonText: string }
);

export interface CreationView {
  kind: "creation";
  raw: Line[];
}

export interface AuthNodeView {
  invocation: InvocationView | CreationView;
  children: AuthNodeView[];
}

export interface AuthEntryView {
  credentials:
    | "source_account"
    | "address"
    | "address_v2"
    | "address_with_delegates"
    | "legacy_preimage"
    | "unknown";
  authorizer: string | null;
  expirationLedger: number | null;
  /** True for legacy credentials: the signature does not cover the address. */
  addressNotSigned: boolean;
  /** Present on `address_with_delegates` entries when delegates are listed. */
  delegates?: DelegateView[];
  root: AuthNodeView;
}

export interface OperationView {
  index: number;
  /** The XDR name of the operation, for example "payment" or "invokeHostFunction". */
  type: string;
  source: string | null;
  invocation?: InvocationView;
  /** Structured explanation for supported classic operations (see `src/operations/`). */
  explanation?: ExplainedOperation;
  auth: AuthEntryView[];
  /** Set for an operation that Readback does not explain. */
  note?: string;
  /** Set when Readback can explain this type of operation, but not this one. */
  unexplainedReason?: OperationReason;
  /** The full raw contents of a non-contract operation. */
  raw?: Line[];
}

export interface TransactionView {
  source: string;
  feeSource?: string;
  /** Fee, memo, time/ledger/sequence preconditions, and extra signers. */
  conditions: TransactionConditions;
  operations: OperationView[];
}

/** Input that Readback cannot read. */
export class ReadbackError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ReadbackError";
    this.code = code;
  }
}
