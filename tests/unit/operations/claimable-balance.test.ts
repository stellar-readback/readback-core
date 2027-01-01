// Tests createClaimableBalance and claimClaimableBalance (readback-core issue #19).
import { StrKey } from "@stellar/stellar-sdk";
import * as xdr from "@stellar/stellar-sdk/xdr";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, context, envelope, type Json } from "../../helpers/build.ts";

const CB_ID = StrKey.encodeClaimableBalance(Buffer.concat([Buffer.from([0]), Buffer.alloc(32, 0xab)]));

function nestedNot(depth: number): xdr.ClaimPredicate {
  let current: xdr.ClaimPredicate = xdr.ClaimPredicate.claimPredicateUnconditional();
  for (let i = 0; i < depth; i++) {
    current = xdr.ClaimPredicate.claimPredicateNot(current);
  }
  return current;
}

describe("claimable balances (#19)", () => {
  it("explains createClaimableBalance with all predicate types and exact max amount", async () => {
    const op: Json = {
      source_account: null,
      body: {
        create_claimable_balance: {
          asset: "native",
          amount: "9223372036854775807",
          claimants: [
            { claimant_type_v0: { destination: BOB, predicate: "unconditional" } },
            {
              claimant_type_v0: {
                destination: ALICE,
                predicate: {
                  and: [
                    { before_absolute_time: "1735689600" },
                    {
                      or: [
                        { before_relative_time: "3600" },
                        { not: { before_relative_time: "60" } },
                      ],
                    },
                  ],
                },
              },
            },
          ],
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    const exp = view.operations[0]?.explanation;
    expect(exp?.kind).toBe("createClaimableBalance");
    if (exp?.kind === "createClaimableBalance") {
      expect(exp.amount.units).toBe("9223372036854775807");
      expect(exp.amount.formatted).toBe("922337203685.4775807");
      expect(exp.claimants).toHaveLength(2);
      expect(exp.claimants[0]?.predicate).toEqual({ kind: "unconditional" });
      expect(exp.claimants[1]?.predicate).toEqual({
        kind: "and",
        predicates: [
          { kind: "before_absolute_time", timestamp: "1735689600", formatted: "2025-01-01T00:00:00Z" },
          {
            kind: "or",
            predicates: [
              { kind: "before_relative_time", seconds: "3600", formatted: "1h" },
              { kind: "not", predicate: { kind: "before_relative_time", seconds: "60", formatted: "1m" } },
            ],
          },
        ],
      });
    }
  });

  it("falls back to raw when a claim predicate is too deep", async () => {
    const tx = xdr.TransactionEnvelope.fromJson({
      tx: {
        tx: {
          source_account: ALICE, fee: 100, seq_num: "1", cond: "none", memo: "none", ext: "v0",
          operations: [],
        },
        signatures: [],
      },
    });
    const deepOp = new xdr.Operation({
      sourceAccount: null,
      body: xdr.OperationBody.createClaimableBalance(new xdr.CreateClaimableBalanceOp({
        asset: xdr.Asset.assetTypeNative(),
        amount: 10_000_000n,
        claimants: [
          xdr.Claimant.claimantTypeV0(new xdr.ClaimantV0({
            destination: xdr.PublicKey.fromJson(BOB) as xdr.PublicKey,
            predicate: nestedNot(20),
          })),
        ],
      })),
    });
    if (tx.type !== "envelopeTypeTx") throw new Error("expected v1 tx");
    tx.v1.tx.operations.push(deepOp);
    const view = await readTransaction(tx.toXdr("base64"), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("explains claimClaimableBalance with balanceId and amountKnown: false", async () => {
    const op: Json = {
      source_account: null,
      body: {
        claim_claimable_balance: {
          balance_id: CB_ID,
        },
      },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    const exp = view.operations[0]?.explanation;
    expect(exp?.kind).toBe("claimClaimableBalance");
    if (exp?.kind === "claimClaimableBalance") {
      expect(exp.amountKnown).toBe(false);
      expect(exp.balanceId).toBe(CB_ID);
    }
  });
});
