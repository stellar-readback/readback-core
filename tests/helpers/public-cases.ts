// Reads the public test cases (tests/fixtures/NOTICE.md). readback-web also uses this file.
import { readdirSync, readFileSync } from "node:fs";
import { xdr } from "@stellar/stellar-sdk";
import { type Json, PUBLIC, sha256 } from "./build.ts";

const FOLDER = new URL("../fixtures/public-cases/", import.meta.url);
export const caseText = (path: string): string => readFileSync(new URL(path, FOLDER), "utf8");
export const readCase = <T>(path: string): T => JSON.parse(caseText(path)) as T;

/** The bytes that a wallet gets for one entry (SEP-43 signAuthEntry). */
export function preimageOf(json: Json): string {
  const { credentials, rootInvocation: invocation } = xdr.SorobanAuthorizationEntry.fromJson(json);
  const networkId = Buffer.from(sha256(PUBLIC), "hex");
  if (credentials.type === "sorobanCredentialsAddressV2") {
    const { address, nonce, signatureExpirationLedger } = credentials.addressV2;
    return xdr.HashIdPreimage.envelopeTypeSorobanAuthorizationWithAddress(
      new xdr.HashIdPreimageSorobanAuthorizationWithAddress({ networkId, nonce, signatureExpirationLedger, address, invocation }),
    ).toXdr("base64");
  }
  if (credentials.type !== "sorobanCredentialsAddress") throw new Error(`no preimage for ${credentials.type}`);
  const { nonce, signatureExpirationLedger } = credentials.address;
  return xdr.HashIdPreimage.envelopeTypeSorobanAuthorization(
    new xdr.HashIdPreimageSorobanAuthorization({ networkId, nonce, signatureExpirationLedger, invocation }),
  ).toXdr("base64");
}

/** Each real transaction and each permission in the cases, as the text that a person pastes. */
export function pastedTexts(): { name: string; kind: "transaction" | "auth_preimage"; text: string }[] {
  return readdirSync(new URL("cases/", FOLDER)).sort().flatMap((file) => {
    const { transaction, auth = [] } = readCase<{ transaction?: string; auth?: Json[] }>(`cases/${file}`);
    return [
      ...(transaction === undefined ? [] : [{ name: file, kind: "transaction" as const, text: readCase<{ envelope_xdr: string }>(transaction).envelope_xdr }]),
      ...auth.map((entry, index) => ({ name: `${file} entry ${index}`, kind: "auth_preimage" as const, text: preimageOf(entry) })),
    ];
  });
}
