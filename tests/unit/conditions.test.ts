// Scaffold for CORE-14. No test is written yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading

import { describe, it } from "vitest";

describe("the fee", () => {
  it.todo("a change of the fee changes the view");
  it.todo("a fee-bump transaction gives the outer fee and its payer");
  it.todo("an outer fee above 2^53 stays exact");
});

describe("the memo", () => {
  it.todo("a transaction with no memo says so");
  it.todo("a text memo");
  it.todo("a text memo with bytes that are not UTF-8");
  it.todo("an ID memo of 2^64 - 1 stays exact");
  it.todo("a hash memo and a return memo are different");
});

describe("the limits", () => {
  it.todo("a transaction with no limits says so");
  it.todo("a time limit of 0 is no limit");
  it.todo("a change of a time limit changes the view");
  it.todo("the last ledger is not included");
  it.todo("the smallest sequence number, the age and the ledger gap");
  it.todo("extra signers");
  it.todo("a V0 transaction gives its time limits and memo");
  it.todo("a fee-bump transaction gives the limits of the inner transaction");
});
