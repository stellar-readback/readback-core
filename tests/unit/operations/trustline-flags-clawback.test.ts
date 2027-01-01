// Tests setTrustLineFlags and clawback (readback-core issue #20).
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, context, envelope, type Json } from "../../helpers/build.ts";

const USDC: Json = { credit_alphanum4: { asset_code: "USDC", issuer: ALICE } };

describe("setTrustLineFlags and clawback (#20)", () => {
  it("explains setting and clearing all three trustline flags in one operation", async () => {
    const op: Json = {
      source_account: null,
      body: {
        set_trust_line_flags: {
          trustor: BOB,
          asset: USDC,
          set_flags: 1 | 4,
          clear_flags: 2,
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "setTrustLineFlags",
      issuer: { address: ALICE, account: ALICE },
      trustor: BOB,
      asset: { kind: "issued", code: "USDC", issuer: ALICE },
      setFlags: ["authorized", "trustline_clawback_enabled"],
      clearFlags: ["authorized_to_maintain_liabilities"],
    });
  });

  it("falls back to raw on an unknown trustline flag bit", async () => {
    const op: Json = {
      source_account: null,
      body: {
        set_trust_line_flags: {
          trustor: BOB,
          asset: USDC,
          set_flags: 8,
          clear_flags: 0,
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
  });

  it("explains clawback with exact amount and source account", async () => {
    const op: Json = {
      source_account: null,
      body: {
        clawback: {
          asset: USDC,
          from: BOB,
          amount: "123456789",
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "clawback",
      issuer: { address: ALICE, account: ALICE },
      from: { address: BOB, account: BOB },
      amount: {
        units: "123456789",
        formatted: "12.3456789",
        asset: { kind: "issued", code: "USDC", issuer: ALICE },
      },
    });
  });
});
