// PRD R13, R14, R15 (CORE-15 and CORE-16): operations without a classic reader fall back to note + raw
import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json } from "../../helpers/build.ts";

const CB_ID = StrKey.encodeClaimableBalance(Buffer.concat([Buffer.from([0]), Buffer.alloc(32, 0x01)]));

describe("operations with no reader (CORE-15, CORE-16)", () => {
  it("each other operation gives a note, raw contents and no explanation", async () => {
    const clawbackCb: Json = {
      source_account: null,
      body: {
        clawback_claimable_balance: {
          balance_id: CB_ID,
        },
      },
    };
    const view = await readTransaction(envelope([clawbackCb], ALICE), context());
    expect(view.operations).toHaveLength(1);
    for (const op of view.operations) {
      expect(op.explanation).toBeUndefined();
      expect(op.note ?? "").not.toBe("");
      expect(op.unexplainedReason).toBeUndefined();
      expect((op.raw ?? []).length).toBeGreaterThan(0);
    }
    expect(() => JSON.stringify(view)).not.toThrow();
  });
});
