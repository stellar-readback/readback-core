// Scaffold for CORE-15. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the parts that more than one operation uses.
// This is a draft for the discussion in https://github.com/stellar-readback/readback-core/issues/1. It is not a decision.

/** An account in a classic operation. */
export interface AccountRef {
  /** The address in the transaction: G, or M for a muxed account. Always show this one. */
  address: string;
  /** The G address below it. It is the same as `address` when the account is not muxed. Compare accounts with this one. */
  account: string;
}

/** A classic asset. The code alone is not sufficient, because any account can use the same code. */
export type AssetView = { kind: "native" } | { kind: "issued"; code: string; issuer: string };

/**
 * An amount of a classic asset, in units of 0.0000001. All classic assets have 7 decimals.
 *
 * Open question: `JSON.stringify` cannot write a `bigint`, and `readback show --json` uses it. The views have
 * only text for amounts now. Must the public view have a `bigint`, a text, or both?
 */
export interface ClassicAmount {
  units: bigint;
  asset: AssetView;
}

/**
 * Why an operation is not explained. The raw contents are then the only result, as for a contract call.
 *
 * Open question: is this a new `ReasonCode`? Each code needs a text in core and in three phrase packs.
 */
export type OperationReason =
  /** A flag, a type or a number that this version does not know. */
  | "unknown_value";

/** The answer of each reader in this folder. */
export type OperationResult<T> = { explained: true; operation: T } | { explained: false; reason: OperationReason };
