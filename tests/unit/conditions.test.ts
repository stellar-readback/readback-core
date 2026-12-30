// PRD E1 (CORE-14): transaction fee, memo, time/ledger/sequence preconditions and extra signers
import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../src/index.ts";
import { ALICE, BOB, CAROL, context, type Json, paymentOp } from "../helpers/build.ts";

const HASH_A = "ab".repeat(32);
const HASH_B = "cd".repeat(32);

function makeTx(txOverrides: Record<string, Json> = {}): string {
  return xdr.TransactionEnvelope.fromJson({
    tx: {
      tx: {
        source_account: ALICE,
        fee: 100,
        seq_num: "1",
        cond: "none",
        memo: "none",
        operations: [paymentOp(BOB, "10000000")],
        ext: "v0",
        ...txOverrides,
      },
      signatures: [],
    },
  }).toXdr("base64");
}

function makeFeeBump(outerFee: string, innerOverrides: Record<string, Json> = {}, feeSource = CAROL): string {
  return xdr.TransactionEnvelope.fromJson({
    tx_fee_bump: {
      tx: {
        fee_source: feeSource,
        fee: outerFee,
        inner_tx: {
          tx: {
            tx: {
              source_account: ALICE,
              fee: 100,
              seq_num: "1",
              cond: "none",
              memo: "none",
              operations: [paymentOp(BOB, "10000000")],
              ext: "v0",
              ...innerOverrides,
            },
            signatures: [],
          },
        },
        ext: "v0",
      },
      signatures: [],
    },
  }).toXdr("base64");
}

describe("the fee (CORE-14)", () => {
  it("a change of the fee changes the view", async () => {
    const a = await readTransaction(makeTx({ fee: 100 }), context());
    const b = await readTransaction(makeTx({ fee: 50_000_000 }), context());
    expect(a.conditions.fee).toMatchObject({ maximum: "100", maximumXlm: "0.00001", payer: ALICE });
    expect(b.conditions.fee).toMatchObject({ maximum: "50000000", maximumXlm: "5", payer: ALICE });
    expect(a.conditions.fee).not.toEqual(b.conditions.fee);
    expect(() => JSON.stringify(a)).not.toThrow();
  });

  it("a fee-bump transaction gives the outer fee, its payer and the inner fee", async () => {
    const view = await readTransaction(makeFeeBump("500000", { fee: 200 }, CAROL), context());
    expect(view.conditions.fee).toMatchObject({
      maximum: "500000",
      maximumXlm: "0.05",
      payer: CAROL,
      inner: "200",
      innerXlm: "0.00002",
    });
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("an outer fee above 2^53 stays exact", async () => {
    const huge = "9007199254740993"; // 2^53 + 1
    const view = await readTransaction(makeFeeBump(huge), context());
    expect(view.conditions.fee.maximum).toBe(huge);
    expect(view.conditions.fee.maximumXlm).toBe("900719925.4740993");
    expect(() => JSON.stringify(view)).not.toThrow();
  });
});

describe("the memo (CORE-14)", () => {
  it("a transaction with no memo says so", async () => {
    const view = await readTransaction(makeTx({ memo: "none" }), context());
    expect(view.conditions.memo).toEqual({ kind: "none" });
  });

  it("a text memo", async () => {
    const view = await readTransaction(makeTx({ memo: { text: "invoice-42" } }), context());
    expect(view.conditions.memo).toEqual({ kind: "text", text: "invoice-42" });
  });

  it("a text memo with bytes that are not UTF-8 or contain control characters is escaped safely", async () => {
    const withMemoBytes = (bytes: Uint8Array): string => {
      const env = xdr.TransactionEnvelope.fromXdr(makeTx(), "base64") as xdr.TransactionEnvelope;
      if (env.type !== "envelopeTypeTx") throw new Error("expected v1 envelope");
      const { tx } = env.v1;
      const updated = new xdr.Transaction({
        sourceAccount: tx.sourceAccount,
        fee: tx.fee,
        seqNum: tx.seqNum,
        cond: tx.cond,
        memo: xdr.Memo.memoText(bytes),
        operations: tx.operations,
        ext: tx.ext,
      });
      return xdr.TransactionEnvelope.envelopeTypeTx(new xdr.TransactionV1Envelope({ tx: updated, signatures: [] })).toXdr("base64");
    };
    const view = await readTransaction(withMemoBytes(new Uint8Array([0x41, 0x0a, 0xff])), context());
    expect(view.conditions.memo.kind).toBe("text");
    if (view.conditions.memo.kind !== "text") throw new Error("expected text memo");
    expect(view.conditions.memo.text).not.toContain("\n");
    expect(view.conditions.memo.text).toContain("A");

    // Two different invalid UTF-8 bytes stay distinguishable.
    const other = await readTransaction(withMemoBytes(new Uint8Array([0x41, 0x0a, 0xfe])), context());
    expect(other.conditions.memo).not.toEqual(view.conditions.memo);
  });

  it("an ID memo of 2^64 - 1 stays exact", async () => {
    const maxU64 = "18446744073709551615";
    const view = await readTransaction(makeTx({ memo: { id: maxU64 } }), context());
    expect(view.conditions.memo).toEqual({ kind: "id", id: maxU64 });
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("a hash memo and a return memo are different", async () => {
    const hashView = await readTransaction(makeTx({ memo: { hash: HASH_A } }), context());
    const returnView = await readTransaction(makeTx({ memo: { return: HASH_A } }), context());
    expect(hashView.conditions.memo).toEqual({ kind: "hash", hash: HASH_A });
    expect(returnView.conditions.memo).toEqual({ kind: "return", hash: HASH_A });
    expect(hashView.conditions.memo).not.toEqual(returnView.conditions.memo);
  });
});

describe("the limits (CORE-14)", () => {
  it("a transaction with no limits says so", async () => {
    const view = await readTransaction(makeTx({ seq_num: "123" }), context());
    expect(view.conditions.time).toEqual({ notBefore: null, notAfter: null });
    expect(view.conditions.ledgers).toEqual({ first: null, before: null });
    expect(view.conditions.sequence).toEqual({
      number: "123",
      minimum: null,
      minimumAge: "0",
      minimumLedgerGap: 0,
    });
    expect(view.conditions.extraSigners).toEqual([]);
  });

  it("a time limit of 0 is no limit", async () => {
    const view = await readTransaction(makeTx({ cond: { time: { min_time: "0", max_time: "0" } } }), context());
    expect(view.conditions.time).toEqual({ notBefore: null, notAfter: null });
  });

  it("a change of a time limit changes the view", async () => {
    const a = await readTransaction(makeTx({ cond: { time: { min_time: "1700000000", max_time: "1700003600" } } }), context());
    const b = await readTransaction(makeTx({ cond: { time: { min_time: "1700000000", max_time: "1700007200" } } }), context());
    expect(a.conditions.time).toEqual({ notBefore: "1700000000", notAfter: "1700003600" });
    expect(b.conditions.time).toEqual({ notBefore: "1700000000", notAfter: "1700007200" });
    expect(a.conditions.time).not.toEqual(b.conditions.time);
  });

  it("the last ledger is not included (maxLedger -> before, 0 -> null)", async () => {
    const bounded = await readTransaction(makeTx({
      cond: { v2: { time_bounds: null, ledger_bounds: { min_ledger: 100, max_ledger: 200 }, min_seq_num: null, min_seq_age: "0", min_seq_ledger_gap: 0, extra_signers: [] } },
    }), context());
    expect(bounded.conditions.ledgers).toEqual({ first: 100, before: 200 });

    const openEnded = await readTransaction(makeTx({
      cond: { v2: { time_bounds: null, ledger_bounds: { min_ledger: 0, max_ledger: 0 }, min_seq_num: null, min_seq_age: "0", min_seq_ledger_gap: 0, extra_signers: [] } },
    }), context());
    expect(openEnded.conditions.ledgers).toEqual({ first: null, before: null });
  });

  it("the smallest sequence number, the age and the ledger gap", async () => {
    const view = await readTransaction(makeTx({
      seq_num: "9007199254740995",
      cond: {
        v2: {
          time_bounds: null,
          ledger_bounds: null,
          min_seq_num: "9007199254740993",
          min_seq_age: "3600",
          min_seq_ledger_gap: 12,
          extra_signers: [],
        },
      },
    }), context());
    expect(view.conditions.sequence).toEqual({
      number: "9007199254740995",
      minimum: "9007199254740993",
      minimumAge: "3600",
      minimumLedgerGap: 12,
    });
  });

  it("extra signers", async () => {
    const signer1 = xdr.SignerKey.signerKeyTypeEd25519(new Uint8Array(32).fill(2)).toJson() as Json;
    const signer2 = xdr.SignerKey.signerKeyTypeHashX(Buffer.from(HASH_B, "hex")).toJson() as Json;
    const view = await readTransaction(makeTx({
      cond: {
        v2: {
          time_bounds: null,
          ledger_bounds: null,
          min_seq_num: null,
          min_seq_age: "0",
          min_seq_ledger_gap: 0,
          extra_signers: [signer1, signer2],
        },
      },
    }), context());
    expect(view.conditions.extraSigners).toHaveLength(2);
    expect(view.conditions.extraSigners[0]).toEqual({ kind: "ed25519", address: BOB });
    expect(view.conditions.extraSigners[1]?.kind).toBe("hash_x");
    expect(view.conditions.extraSigners[1]?.address).toMatch(/^X[A-Z2-7]{55}$/);
  });

  it("a V0 transaction gives its fee, sequence, time limits and memo", async () => {
    const v0 = xdr.TransactionEnvelope.fromJson({
      tx_v0: {
        tx: {
          source_account_ed25519: "01".repeat(32),
          fee: 300,
          seq_num: "77",
          time_bounds: { min_time: "1000", max_time: "2000" },
          memo: { text: "v0-memo" },
          operations: [paymentOp(BOB, "10000000")],
          ext: "v0",
        },
        signatures: [],
      },
    }).toXdr("base64");
    const view = await readTransaction(v0, context());
    expect(view.conditions).toMatchObject({
      fee: { maximum: "300", maximumXlm: "0.00003", payer: ALICE },
      memo: { kind: "text", text: "v0-memo" },
      time: { notBefore: "1000", notAfter: "2000" },
      ledgers: { first: null, before: null },
      sequence: { number: "77", minimum: null, minimumAge: "0", minimumLedgerGap: 0 },
      extraSigners: [],
    });
  });

  it("a fee-bump transaction gives the limits and memo of the inner transaction", async () => {
    const view = await readTransaction(makeFeeBump("900", {
      seq_num: "55",
      memo: { text: "inner-memo" },
      cond: { time: { min_time: "500", max_time: "1500" } },
    }, CAROL), context());
    expect(view.conditions.fee).toMatchObject({ maximum: "900", payer: CAROL, inner: "100" });
    expect(view.conditions.memo).toEqual({ kind: "text", text: "inner-memo" });
    expect(view.conditions.time).toEqual({ notBefore: "500", notAfter: "1500" });
    expect(view.conditions.sequence.number).toBe("55");
  });
});
