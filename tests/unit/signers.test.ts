// PRD E1, R15 (CORE-14 and CORE-16): all four Stellar signer key types
import { StrKey, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../src/index.ts";
import { ALICE, BOB, context, type Json, paymentOp } from "../helpers/build.ts";

async function readExtraSigner(key: xdr.SignerKey) {
  const tx = xdr.TransactionEnvelope.fromJson({
    tx: {
      tx: {
        source_account: ALICE,
        fee: 100,
        seq_num: "1",
        cond: {
          v2: {
            time_bounds: null,
            ledger_bounds: null,
            min_seq_num: null,
            min_seq_age: "0",
            min_seq_ledger_gap: 0,
            extra_signers: [key.toJson() as Json],
          },
        },
        memo: "none",
        operations: [paymentOp(BOB, "10000000")],
        ext: "v0",
      },
      signatures: [],
    },
  }).toXdr("base64");
  const view = await readTransaction(tx, context());
  expect(() => JSON.stringify(view)).not.toThrow();
  return view.conditions.extraSigners[0];
}

describe("a signer key (CORE-14, CORE-16)", () => {
  it("an account key gives a G address", async () => {
    const key = xdr.SignerKey.signerKeyTypeEd25519(new Uint8Array(32).fill(2));
    expect(await readExtraSigner(key)).toEqual({ kind: "ed25519", address: BOB });
  });

  it("the hash of a transaction gives a T address", async () => {
    const bytes = new Uint8Array(32).fill(0x22);
    const key = xdr.SignerKey.signerKeyTypePreAuthTx(bytes);
    expect(await readExtraSigner(key)).toEqual({
      kind: "pre_auth_tx",
      address: StrKey.encodePreAuthTx(bytes),
    });
  });

  it("a SHA-256 hash gives an X address", async () => {
    const bytes = new Uint8Array(32).fill(0x33);
    const key = xdr.SignerKey.signerKeyTypeHashX(bytes);
    expect(await readExtraSigner(key)).toEqual({
      kind: "hash_x",
      address: StrKey.encodeSha256Hash(bytes),
    });
  });

  it("a key with a payload gives a P address, the account and the payload", async () => {
    const payload = Buffer.from("deadbeef0102", "hex");
    const sp = new xdr.SignerKeyEd25519SignedPayload({ ed25519: new Uint8Array(32).fill(1), payload });
    const key = xdr.SignerKey.signerKeyTypeEd25519SignedPayload(sp);
    expect(await readExtraSigner(key)).toEqual({
      kind: "signed_payload",
      address: String(key.toJson()),
      account: ALICE,
      payload: "deadbeef0102",
    });
  });
});
