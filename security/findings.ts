/**
 * - `block`: never correct in this project. It always fails.
 * - `review`: can be correct, but a maintainer must look at it. It fails for a change from outside the organization
 *   until a maintainer approves that exact commit.
 */
export type Level = "block" | "review";

export interface Finding {
  level: Level;
  file: string;
  line?: number;
  message: string;
}

/** One changed file. `before` is null for a new file, and `after` is null for a deleted file. */
export interface ChangedFile {
  path: string;
  /** The git mode after the change, for example `100644`. `000000` is a deleted file. */
  mode: string;
  before: Buffer | null;
  after: Buffer | null;
}
