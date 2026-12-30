// Scaffold for CORE-15. No test is written yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading

import { describe, it } from "vitest";

describe("payment", () => {
  it.todo("XLM: gives who pays, who receives and the amount");
  it.todo("an issued asset always gives its issuer");
  it.todo("a muxed receiver gives the M address and the G address");
  it.todo("a different operation source is the account that pays");
  it.todo("in a fee-bump transaction, the source of the inner transaction pays");
  it.todo("the largest amount stays exact");
  it.todo("the raw contents are still there");
});
