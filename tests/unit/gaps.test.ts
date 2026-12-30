// Scaffold for CORE-4 and CORE-5. No test is written yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m1-correct-and-honest-results

import { describe, it } from "vitest";

describe("members with no label", () => {
  it.todo("a struct with a labelled amount and a receiver with no label gives 1");
  it.todo("a tuple with a labelled amount and a receiver with no label gives 1");
  it.todo("a struct with a label for each member gives 0");
  it.todo("a parameter with no label is counted in omitted only");
  it.todo("a list item with no label is counted in unshownItems only");
});

describe("fields outside a list", () => {
  it.todo("a pool call with 1 action and labels for 8 gives 14 outside fields and 0 values with no label");
  it.todo("omitted keeps the number that the standard demands");
});
