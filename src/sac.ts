import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import * as xdr from "@stellar/stellar-sdk/xdr";
import { compileFunction, type CompiledFunction } from "./descriptor.ts";
import type { Input, SpecIndex } from "./spec.ts";
import type { FunctionDescriptor } from "./types.ts";

export interface VerifiedAsset {
  /** The asset code, or "XLM" for the native asset. */
  code: string;
  issuer: string | null;
  /** "XLM" or "CODE:ISSUER". */
  label: string;
}

export function networkId(passphrase: string): string {
  return bytesToHex(sha256(utf8ToBytes(passphrase)));
}

/** The contract ID of a Stellar asset on a network, or null when the asset text is not correct. */
export function assetContractId(asset: string, networkPassphrase: string): string | null {
  let json: xdr.JsonValue;
  if (asset === "native") {
    json = "native";
  } else {
    const match = /^([A-Za-z0-9]{1,12}):(G[A-Z2-7]{55})$/.exec(asset);
    const [, code, issuer] = match ?? [];
    if (!code || !issuer) return null;
    json = { [code.length <= 4 ? "credit_alphanum4" : "credit_alphanum12"]: { asset_code: code, issuer } };
  }
  try {
    const preimage = xdr.HashIdPreimage.fromJson({
      contract_id: { network_id: networkId(networkPassphrase), contract_id_preimage: { asset: json } },
    });
    return xdr.ScAddress.scAddressTypeContract(new xdr.ContractId(sha256(preimage.toXdr()))).toJson() as string;
  } catch {
    return null; // for example, an issuer with an incorrect checksum
  }
}

/** The asset, only if it hashes to the contract ID (SEP 5.3). */
export function verifyAsset(asset: string, contract: string, networkPassphrase: string): VerifiedAsset | null {
  if (assetContractId(asset, networkPassphrase) !== contract) return null;
  if (asset === "native") return { code: "XLM", issuer: null, label: "XLM" };
  const [code = "", issuer = ""] = asset.split(":");
  return { code, issuer, label: asset };
}

export const SAC_DECIMALS = 7;

const ADDRESS = xdr.ScSpecTypeDef.scSpecTypeAddress();
const MUXED = xdr.ScSpecTypeDef.scSpecTypeMuxedAddress();
const I128 = xdr.ScSpecTypeDef.scSpecTypeI128();
const U32 = xdr.ScSpecTypeDef.scSpecTypeU32();

const amount = (label: string) => ({ path: ["amount"], label, format: "amount" as const, token: { self: true as const } });

/** The fixed function descriptors of SEP 5.3. The names bind to argument positions. */
const BUILT_IN: Record<string, { inputs: Input[]; descriptor: FunctionDescriptor }> = {
  transfer: {
    inputs: [{ name: "from", type: ADDRESS }, { name: "to", type: MUXED }, { name: "amount", type: I128 }],
    descriptor: {
      intent: "Send tokens",
      auth: ["from"],
      fields: [amount("Amount"), { path: ["to"], label: "Recipient" }, { path: ["from"], label: "From" }],
    },
  },
  approve: {
    inputs: [
      { name: "from", type: ADDRESS }, { name: "spender", type: ADDRESS },
      { name: "amount", type: I128 }, { name: "live_until_ledger", type: U32 },
    ],
    descriptor: {
      intent: "Approve token spending",
      auth: ["from"],
      fields: [
        { path: ["spender"], label: "Spender" },
        amount("Allowance"),
        { path: ["live_until_ledger"], label: "Expires (ledger)" },
        { path: ["from"], label: "Owner" },
      ],
    },
  },
  burn: {
    inputs: [{ name: "from", type: ADDRESS }, { name: "amount", type: I128 }],
    descriptor: { intent: "Burn tokens", auth: ["from"], fields: [amount("Amount"), { path: ["from"], label: "From" }] },
  },
  trust: {
    inputs: [{ name: "addr", type: ADDRESS }],
    descriptor: { intent: "Add trustline", auth: ["addr"], fields: [{ path: ["addr"], label: "Account" }] },
  },
};

const NO_SPEC: SpecIndex = { functions: new Map(), structs: new Map() };

export function builtInFunction(name: string): CompiledFunction | null {
  const found = Object.hasOwn(BUILT_IN, name) ? BUILT_IN[name] : undefined;
  if (!found) return null;
  const result = compileFunction(found.descriptor, found.inputs, NO_SPEC);
  if (!result.ok) throw new Error(`The built-in rule for ${name} is not correct.`);
  return result.compiled;
}
