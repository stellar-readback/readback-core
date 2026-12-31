// PRD R15 (CORE-16): setOptions operation explanation
import { StrKey, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, context, envelope, type Json } from "../../helpers/build.ts";

function setOptionsOp(options: Record<string, Json>, sourceAccount: string | null = null): Json {
  return {
    source_account: sourceAccount,
    body: {
      set_options: {
        inflation_dest: null,
        clear_flags: null,
        set_flags: null,
        master_weight: null,
        low_threshold: null,
        med_threshold: null,
        high_threshold: null,
        home_domain: null,
        signer: null,
        ...options,
      },
    },
  };
}

describe("setOptions (CORE-16)", () => {
  it("gives only the settings that change", async () => {
    const empty = await readTransaction(envelope([setOptionsOp({})], ALICE), context());
    expect(empty.operations[0]?.explanation).toEqual({
      kind: "setOptions",
      account: { address: ALICE, account: ALICE },
      changes: [],
    });

    const one = await readTransaction(envelope([setOptionsOp({ master_weight: 0 })], ALICE), context());
    expect(one.operations[0]?.explanation).toEqual({
      kind: "setOptions",
      account: { address: ALICE, account: ALICE },
      changes: [{ setting: "masterWeight", weight: 0 }],
    });
    expect(() => JSON.stringify(one)).not.toThrow();
  });

  it("the inflation destination", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ inflation_dest: BOB })], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [{ setting: "inflationDest", account: BOB }],
    });
  });

  it("each flag that is set and each flag that is cleared", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ clear_flags: 1 | 2, set_flags: 4 | 8 })], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [
        { setting: "clearFlags", flags: ["auth_required", "auth_revocable"] },
        { setting: "setFlags", flags: ["auth_immutable", "auth_clawback_enabled"] },
      ],
    });
  });

  it("an unknown flag bit gives the raw contents with no explanation", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ set_flags: 16 })], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
    expect(view.operations[0]?.note).toContain("does not know");
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("the weight of the master key", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ master_weight: 10 })], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [{ setting: "masterWeight", weight: 10 }],
    });
  });

  it("each of the three thresholds", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ low_threshold: 1, med_threshold: 2, high_threshold: 3 })], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [
        { setting: "lowThreshold", weight: 1 },
        { setting: "medThreshold", weight: 2 },
        { setting: "highThreshold", weight: 3 },
      ],
    });
  });

  it("the home domain, and an empty home domain", async () => {
    const set = await readTransaction(envelope([setOptionsOp({ home_domain: "example.com" })], ALICE), context());
    expect(set.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [{ setting: "homeDomain", domain: "example.com" }],
    });

    const cleared = await readTransaction(envelope([setOptionsOp({ home_domain: "" })], ALICE), context());
    expect(cleared.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [{ setting: "homeDomain", domain: "" }],
    });
  });

  it("a home domain with control characters is escaped safely", async () => {
    const env = xdr.TransactionEnvelope.fromXdr(envelope([setOptionsOp({ home_domain: "a.com" })], ALICE), "base64") as xdr.TransactionEnvelope;
    if (env.type !== "envelopeTypeTx") throw new Error("expected v1 envelope");
    const { tx } = env.v1;
    const op = new xdr.Operation({
      sourceAccount: null,
      body: xdr.OperationBody.setOptions(new xdr.SetOptionsOp({
        inflationDest: null,
        clearFlags: null,
        setFlags: null,
        masterWeight: null,
        lowThreshold: null,
        medThreshold: null,
        highThreshold: null,
        homeDomain: new Uint8Array([0x61, 0x0a, 0x1b, 0x62]),
        signer: null,
      })),
    });
    const updated = new xdr.Transaction({
      sourceAccount: tx.sourceAccount,
      fee: tx.fee,
      seqNum: tx.seqNum,
      cond: tx.cond,
      memo: tx.memo,
      operations: [op],
      ext: tx.ext,
    });
    const encoded = xdr.TransactionEnvelope.envelopeTypeTx(new xdr.TransactionV1Envelope({ tx: updated, signatures: [] })).toXdr("base64");
    const view = await readTransaction(encoded, context());
    const change = view.operations[0]?.explanation?.kind === "setOptions" ? view.operations[0].explanation.changes[0] : undefined;
    expect(change?.setting).toBe("homeDomain");
    if (change?.setting !== "homeDomain") throw new Error("expected homeDomain");
    // eslint-disable-next-line no-control-regex
    expect(change.domain).not.toMatch(/[\u0000-\u001f\u007f]/);
  });

  it("a new signer of each of the four types", async () => {
    const preAuthBytes = new Uint8Array(32).fill(0x22);
    const hashXBytes = new Uint8Array(32).fill(0x33);
    const sp = new xdr.SignerKeyEd25519SignedPayload({ ed25519: new Uint8Array(32).fill(1), payload: Buffer.from("cafe", "hex") });
    const keys: [xdr.SignerKey, object][] = [
      [xdr.SignerKey.signerKeyTypeEd25519(new Uint8Array(32).fill(2)), { kind: "ed25519", address: BOB }],
      [xdr.SignerKey.signerKeyTypePreAuthTx(preAuthBytes), { kind: "pre_auth_tx", address: StrKey.encodePreAuthTx(preAuthBytes) }],
      [xdr.SignerKey.signerKeyTypeHashX(hashXBytes), { kind: "hash_x", address: StrKey.encodeSha256Hash(hashXBytes) }],
      [xdr.SignerKey.signerKeyTypeEd25519SignedPayload(sp), { kind: "signed_payload", account: ALICE, payload: "cafe" }],
    ];
    for (const [key, expected] of keys) {
      const view = await readTransaction(envelope([setOptionsOp({ signer: { key: key.toJson() as Json, weight: 5 } })], ALICE), context());
      expect(view.operations[0]?.explanation).toMatchObject({
        kind: "setOptions",
        changes: [{ setting: "signer", key: expected, weight: 5 }],
      });
    }
  });

  it("a signer with the weight 0 is a removal", async () => {
    const key = xdr.SignerKey.signerKeyTypeEd25519(new Uint8Array(32).fill(2)).toJson() as Json;
    const view = await readTransaction(envelope([setOptionsOp({ signer: { key, weight: 0 } })], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "setOptions",
      changes: [{ setting: "signer", key: { kind: "ed25519", address: BOB }, weight: 0 }],
    });
  });

  it("the raw contents are still there", async () => {
    const view = await readTransaction(envelope([setOptionsOp({ home_domain: "example.com" })], ALICE), context());
    const op = view.operations[0];
    expect(op?.explanation?.kind).toBe("setOptions");
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
    expect(JSON.stringify(op?.raw)).toContain("example.com");
  });
});
