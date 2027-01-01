// Tests bumpSequence (readback-core issue #24).
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json } from "../../helpers/build.ts";

describe("bumpSequence (#24)", () => {
  it("explains bumpSequence keeping the largest 64-bit signed integer exact", async () => {
    const op: Json = {
      source_account: null,
      body: { bump_sequence: { bump_to: "9223372036854775807" } },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "bumpSequence",
      account: { address: ALICE, account: ALICE },
      bumpTo: "9223372036854775807",
    });
  });

  it("falls back to raw when bumpTo is negative", async () => {
    const op: Json = {
      source_account: null,
      body: { bump_sequence: { bump_to: "-1" } },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
  });
});
