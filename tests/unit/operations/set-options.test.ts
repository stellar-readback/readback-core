// Scaffold for CORE-16. No test is written yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading

import { describe, it } from "vitest";

describe("setOptions", () => {
  it.todo("gives only the settings that change");
  it.todo("the inflation destination");
  it.todo("each flag that is set and each flag that is cleared");
  it.todo("an unknown flag gives the raw contents with a reason");
  it.todo("the weight of the master key");
  it.todo("each of the three thresholds");
  it.todo("the home domain, and an empty home domain");
  it.todo("a home domain with control characters is escaped");
  it.todo("a new signer of each of the four types");
  it.todo("a signer with the weight 0 is a removal");
  it.todo("the raw contents are still there");
});
