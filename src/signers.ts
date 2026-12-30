import { bytesToHex } from "@noble/hashes/utils.js";
import * as xdr from "@stellar/stellar-sdk/xdr";
import type { Satisfies } from "./type-checks.ts";

/**
 * A key that can sign. `address` is the strkey: G for an account key, T for the hash of a transaction, X for a
 * SHA-256 hash, and P for a key with a payload. No secret is in this data.
 */
export type SignerKeyView =
  | { kind: "ed25519"; address: string }
  /** One transaction with this hash is approved. No signature is necessary. */
  | { kind: "pre_auth_tx"; address: string }
  /** A person who shows the value behind this hash can approve. */
  | { kind: "hash_x"; address: string }
  /** The key `account` must sign `payload`, which is hex text of 64 bytes or less. */
  | { kind: "signed_payload"; address: string; account: string; payload: string };

/** The view for each type in the XDR. The type check fails if the SDK gets a new type of key. */
export type SignerKinds = Satisfies<Record<xdr.SignerKeyVariantName, SignerKeyView["kind"]>, {
  signerKeyTypeEd25519: "ed25519";
  signerKeyTypePreAuthTx: "pre_auth_tx";
  signerKeyTypeHashX: "hash_x";
  signerKeyTypeEd25519SignedPayload: "signed_payload";
}>;

/** Converts an XDR signer key into a JSON-safe view. */
export function readSignerKey(key: xdr.SignerKey): SignerKeyView {
  const address = String(key.toJson());
  switch (key.type) {
    case "signerKeyTypeEd25519":
      return { kind: "ed25519", address };
    case "signerKeyTypePreAuthTx":
      return { kind: "pre_auth_tx", address };
    case "signerKeyTypeHashX":
      return { kind: "hash_x", address };
    case "signerKeyTypeEd25519SignedPayload": {
      const { ed25519, payload } = key.ed25519SignedPayload;
      const account = String(xdr.PublicKey.publicKeyTypeEd25519(ed25519).toJson());
      return { kind: "signed_payload", address, account, payload: bytesToHex(payload) };
    }
  }
}
