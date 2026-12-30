// Scaffold for CORE-14. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the fee, the memo and the limits of a transaction. A person must first answer CORE-13.
// A V0 transaction has only a fee, a sequence number, time bounds and a memo. In a fee-bump transaction, all values except the fee come from the inner transaction.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { SignerKeyView } from "./signers.ts";
import type { Satisfies } from "./type-checks.ts";

/** All fees are in units of 0.0000001 XLM. */
export interface FeeView {
  /** The most that the network can take. For a fee-bump transaction, this is the outer fee. */
  maximum: bigint;
  /** The account that pays: the fee source of a fee-bump transaction, or the source of the transaction. */
  payer: string;
  /** Only for a fee-bump transaction: the fee in the inner transaction. The payer does not pay it in addition. */
  inner?: bigint;
  /**
   * Only for a contract call with resource data: the part of the fee for resources.
   *
   * Open question: is this part useful for a person, or is `maximum` sufficient?
   */
  resources?: bigint;
}

export type MemoView =
  | { kind: "none" }
  /**
   * 28 bytes or less, and untrusted.
   *
   * Open question: the bytes can be incorrect UTF-8. Draft: escape them as `rawValue` does. An exchange compares
   * the exact bytes, so must the view also have them as hex text?
   */
  | { kind: "text"; text: string }
  | { kind: "id"; id: bigint }
  /** 32 bytes as hex text. */
  | { kind: "hash" | "return"; hash: string };

/** The view for each type in the XDR. The type check fails if the SDK gets a new type of memo. */
export type MemoKinds = Satisfies<Record<xdr.MemoVariantName, MemoView["kind"]>, {
  memoNone: "none";
  memoText: "text";
  memoId: "id";
  memoHash: "hash";
  memoReturn: "return";
}>;

/** Seconds since 1970. The network accepts the two times themselves. In the XDR, 0 means "no limit": the view has null. */
export interface TimeLimits {
  notBefore: bigint | null;
  notAfter: bigint | null;
}

/** In the XDR, 0 means "no limit": the view has null. */
export interface LedgerLimits {
  /** The first ledger in which the transaction can run. */
  first: number | null;
  /** The transaction cannot run in this ledger or a later one. `maxLedger` in the XDR is not included in the limit. */
  before: number | null;
}

export interface SequenceRules {
  /** The sequence number of the transaction. */
  number: bigint;
  /**
   * The account can have each sequence number from this one up to `number` - 1. If null, it must have exactly
   * `number` - 1.
   */
  minimum: bigint | null;
  /** Seconds since the sequence number of the account changed. 0 means no rule. */
  minimumAge: bigint;
  /** Ledgers since the sequence number of the account changed. 0 means no rule. */
  minimumLedgerGap: number;
}

/**
 * Open question: is this one key in `TransactionView`, or are the parts separate keys? `feeSource` is already there,
 * and `FeeView.payer` repeats it.
 */
export interface TransactionConditions {
  fee: FeeView;
  memo: MemoView;
  time: TimeLimits;
  ledgers: LedgerLimits;
  sequence: SequenceRules;
  /** Keys that must also approve. The network permits two or less. */
  extraSigners: SignerKeyView[];
}

/** Planned function. */
export type ReadConditions = (envelope: xdr.TransactionEnvelope) => TransactionConditions;
