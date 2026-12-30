// PRD R14 (CORE-15): payment operation explanation
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, CAROL, context, envelope, feeBump, type Json, muxedAccount, USDC_ISSUER } from "../../helpers/build.ts";

function payment(
  destination: string,
  amount: string,
  asset: Json = "native",
  sourceAccount: string | null = null,
): Json {
  return { source_account: sourceAccount, body: { payment: { destination, asset, amount } } };
}

describe("payment (CORE-15)", () => {
  it("XLM: gives who pays, who receives and the amount", async () => {
    const view = await readTransaction(envelope([payment(BOB, "250000000")], ALICE), context());
    const op = view.operations[0];
    expect(op?.explanation).toEqual({
      kind: "payment",
      from: { address: ALICE, account: ALICE },
      to: { address: BOB, account: BOB },
      amount: { units: "250000000", formatted: "25", asset: { kind: "native" } },
    });
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("an issued asset always gives its issuer (4-char and 12-char codes)", async () => {
    const usdc: Json = { credit_alphanum4: { asset_code: "USDC", issuer: USDC_ISSUER } };
    const longCode: Json = { credit_alphanum12: { asset_code: "STELLARTOKEN", issuer: CAROL } };
    const view = await readTransaction(envelope([payment(BOB, "12345678", usdc), payment(BOB, "1", longCode)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "payment",
      amount: { units: "12345678", formatted: "1.2345678", asset: { kind: "issued", code: "USDC", issuer: USDC_ISSUER } },
    });
    expect(view.operations[1]?.explanation).toMatchObject({
      kind: "payment",
      amount: { units: "1", formatted: "0.0000001", asset: { kind: "issued", code: "STELLARTOKEN", issuer: CAROL } },
    });
  });

  it("a muxed receiver gives the M address and the G address", async () => {
    const muxed = muxedAccount(2, 42n);
    const view = await readTransaction(envelope([payment(muxed, "10000000")], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "payment",
      to: { address: muxed, account: BOB },
    });
  });

  it("a different operation source is the account that pays", async () => {
    const muxedCarol = muxedAccount(3, 9n);
    const view = await readTransaction(envelope([payment(BOB, "10000000", "native", muxedCarol)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "payment",
      from: { address: muxedCarol, account: CAROL },
    });
  });

  it("in a fee-bump transaction, the source of the inner transaction pays", async () => {
    const view = await readTransaction(feeBump([payment(BOB, "10000000")], ALICE, CAROL), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "payment",
      from: { address: ALICE, account: ALICE },
    });
  });

  it("the largest amount (i64 max) stays exact", async () => {
    const maxI64 = "9223372036854775807";
    const view = await readTransaction(envelope([payment(BOB, maxI64)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "payment",
      amount: { units: maxI64, formatted: "922337203685.4775807", asset: { kind: "native" } },
    });
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("the raw contents are still there", async () => {
    const view = await readTransaction(envelope([payment(BOB, "250000000")], ALICE), context());
    const op = view.operations[0];
    expect(op?.explanation?.kind).toBe("payment");
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
    expect(JSON.stringify(op?.raw)).toContain("250000000");
    expect(JSON.stringify(op?.raw)).toContain(BOB);
  });
});
