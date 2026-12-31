import { ReadbackError } from "./types.ts";

/** The kind of data source that failed. */
export type DataSource = "token" | "descriptor";

/** Distinguishes an empty answer from a failed request, without carrying untrusted server text. */
export type SourceAnswer<T> = { answered: true; value: T } | { answered: false };

/** Identifies a failed data source without repeating untrusted error messages. */
export interface SourceFailure {
  source: DataSource;
  /** The contract ID of the token, or the Wasm hash of the label file. */
  id: string;
}

/** Runs an external source lookup and distinguishes throwing from returning an empty result. */
export async function trySource<T>(read: () => Promise<T>): Promise<SourceAnswer<T>> {
  try {
    return { answered: true, value: await read() };
  } catch (error) {
    if (error instanceof ReadbackError && error.code === "aborted") throw error;
    return { answered: false };
  }
}
