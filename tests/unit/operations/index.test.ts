// PRD R13, R14, R15 (CORE-15 and CORE-16): operations without a classic reader fall back to note + raw
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, context, envelope, type Json } from "../../helpers/build.ts";

describe("operations with no reader (CORE-15, CORE-16)", () => {
  it("each other operation gives a note, raw contents and no explanation", async () => {
    const sellOffer: Json = {
      source_account: null,
      body: {
        manage_sell_offer: {
          selling: "native",
          buying: { credit_alphanum4: { asset_code: "USDC", issuer: BOB } },
          amount: "10000000",
          price: { n: 1, d: 2 },
          offer_id: "0",
        },
      },
    };
    const bumpSeq: Json = {
      source_account: null,
      body: { bump_sequence: { bump_to: "999" } },
    };
    const view = await readTransaction(envelope([sellOffer, bumpSeq], ALICE), context());
    expect(view.operations).toHaveLength(2);
    for (const op of view.operations) {
      expect(op.explanation).toBeUndefined();
      expect(op.note ?? "").not.toBe("");
      expect(op.unexplainedReason).toBeUndefined();
      expect((op.raw ?? []).length).toBeGreaterThan(0);
    }
    expect(() => JSON.stringify(view)).not.toThrow();
  });
});
