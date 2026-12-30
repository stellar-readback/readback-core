// Scaffold for CORE-6. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m1-correct-and-honest-results
// What belongs here: the difference between "the source has nothing" and "the source failed".
// Refactor first: `createRpcResolver` in `src/rpc.ts` changes a failed `decimals` or `symbol` request into "no data", so `src/read.ts` cannot see it.
// `Resolver.token` must be able to report a failure. This changes the behaviour of an exported interface.

/**
 * The source that failed.
 *
 * Open question: a failed contract request gives `contract_unresolved` now, as a contract that does not exist does.
 * The apps find this failure with their own code. Must core report it here too?
 */
export type DataSource = "token" | "descriptor";

/** Replaces "null" and "an empty list" for a failed request inside the reader. */
export type SourceAnswer<T> = { answered: true; value: T } | { answered: false };

/**
 * One failure. It never has the message of the server, because that text is untrusted.
 *
 * Open question: a token failure can be a mark on `Line`, beside `unscaled`. A failed label source stops the
 * explanation, so it needs a `ReasonCode`. Is one new code sufficient for both?
 */
export interface SourceFailure {
  source: DataSource;
  /** The contract ID of the token, or the Wasm hash of the label file. */
  id: string;
}
