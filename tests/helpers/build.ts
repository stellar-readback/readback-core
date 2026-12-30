// Builders for ledger values. The JSON shapes are the XDR-JSON of SEP-51.
import { createHash } from "node:crypto";
import { StrKey, xdr } from "@stellar/stellar-sdk";
import type { ContractInfo, ReadContext, TokenMetadata } from "../../src/index.ts";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export const PUBLIC = "Public Global Stellar Network ; September 2015";
export const TESTNET = "Test SDF Network ; September 2015";

export const account = (n: number): string => StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(n));
export const contract = (n: number): string => StrKey.encodeContract(new Uint8Array(32).fill(n));
export const hashOf = (n: number): string => n.toString(16).padStart(2, "0").repeat(32);
export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

export const ALICE = account(1);
export const BOB = account(2);
export const CAROL = account(3);
export const APP = contract(11);
export const TOKEN = contract(12);
export const OTHER_TOKEN = contract(13);
export const APP_HASH = hashOf(0xa1);
export const TOKEN_HASH = hashOf(0xb2);

// Mainnet pairs of contract ID and asset, from the public test cases (tests/fixtures/NOTICE.md).
export const XLM_SAC = "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA";
export const USDC_SAC = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
export const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
export const USDC = `USDC:${USDC_ISSUER}`;

export const val = (json: Json): xdr.ScVal => xdr.ScVal.fromJson(json) as xdr.ScVal;
export const vals = (...json: Json[]): xdr.ScVal[] => json.map(val);
export const addr = (address: string): Json => ({ address });
export const i128 = (n: bigint | number): Json => ({ i128: String(n) });
export const u64 = (n: bigint | number): Json => ({ u64: String(n) });
export const struct = (members: Record<string, Json>): Json => ({
  map: Object.keys(members).sort().map((name) => ({ key: { symbol: name }, val: members[name] ?? "void" })),
});

export function muxedAccount(n: number, id: bigint): string {
  const bytes = new Uint8Array(40).fill(n, 0, 32);
  new DataView(bytes.buffer).setBigUint64(32, id);
  return StrKey.encodeMed25519PublicKey(bytes);
}

export function muxedContractVal(n: number, id: bigint): xdr.ScVal {
  const contractId = new xdr.ContractId(new Uint8Array(32).fill(n));
  return xdr.ScVal.scvAddress(xdr.ScAddress.scAddressTypeMuxedContract(new xdr.MuxedContract({ id, contractId })));
}

// Contract interface (SEP-48)
export const vecOf = (type: Json): Json => ({ vec: { element_type: type } });
export const optionOf = (type: Json): Json => ({ option: { value_type: type } });
export const mapOf = (key: Json, value: Json): Json => ({ map: { key_type: key, value_type: value } });
export const tupleOf = (...types: Json[]): Json => ({ tuple: { value_types: types } });
export const udt = (name: string): Json => ({ udt: { name } });

export const fnSpec = (name: string, inputs: [string, Json][]): xdr.ScSpecEntry =>
  xdr.ScSpecEntry.fromJson({
    function_v0: { doc: "", name, inputs: inputs.map(([n, type]) => ({ doc: "", name: n, type })), outputs: [] },
  }) as xdr.ScSpecEntry;

export const structSpec = (name: string, fields: [string, Json][]): xdr.ScSpecEntry =>
  xdr.ScSpecEntry.fromJson({
    udt_struct_v0: { doc: "", lib: "", name, fields: fields.map(([n, type]) => ({ doc: "", name: n, type })) },
  }) as xdr.ScSpecEntry;

export const enumSpec = (name: string): xdr.ScSpecEntry =>
  xdr.ScSpecEntry.fromJson({
    udt_enum_v0: { doc: "", lib: "", name, cases: [{ doc: "", name: "One", value: 1 }] },
  }) as xdr.ScSpecEntry;

// Descriptors
export interface FieldJson { path: Json; label: Json; [key: string]: Json }
export const document = (functions: Record<string, Json>, wasmHash = APP_HASH): string =>
  JSON.stringify({ version: 1, wasm_hashes: [wasmHash], functions });

// Data sources
export interface World {
  contracts?: Record<string, ContractInfo>;
  tokens?: Record<string, TokenMetadata[]>;
  descriptors?: Record<string, string>;
  passphrase?: string;
}

export function context(world: World = {}): ReadContext {
  const contracts = new Map(Object.entries(world.contracts ?? {}));
  const tokens = new Map(Object.entries(world.tokens ?? {}));
  const descriptors = new Map(Object.entries(world.descriptors ?? {}));
  return {
    networkPassphrase: world.passphrase ?? PUBLIC,
    resolver: {
      contract: (id) => Promise.resolve(contracts.get(id) ?? { kind: "unresolved", reason: "contract_unresolved" }),
      token: (id) => Promise.resolve(tokens.get(id) ?? []),
    },
    descriptors: { find: (hash) => Promise.resolve(descriptors.get(hash) ?? null) },
  };
}

// Authorization
export interface Node { contract: string; fn: string; args: Json[]; children?: Node[] }
export const invocationJson = (node: Node): Json => ({
  function: { contract_fn: { contract_address: node.contract, function_name: node.fn, args: node.args } },
  sub_invocations: (node.children ?? []).map(invocationJson),
});

const signed = (address: string, expiration: number): { [key: string]: Json } => ({
  address, nonce: "7", signature_expiration_ledger: expiration, signature: "void",
});

export const credentials = {
  source: (): Json => "source_account",
  legacy: (address: string, expiration = 5000): Json => ({ address: signed(address, expiration) }),
  v2: (address: string, expiration = 5000): Json => ({ address_v2: signed(address, expiration) }),
  delegates: (address: string, delegate: string, expiration = 5000): Json => ({
    address_with_delegates: {
      address_credentials: signed(address, expiration),
      delegates: [{ address: delegate, signature: "void", nested_delegates: [] }],
    },
  }),
};

export const authEntry = (creds: Json, root: Json): Json => ({ credentials: creds, root_invocation: root });

// Transactions
export const invokeOp = (node: Node, auth: Json[] = [], source: string | null = null): Json => ({
  source_account: source,
  body: {
    invoke_host_function: {
      host_function: { invoke_contract: { contract_address: node.contract, function_name: node.fn, args: node.args } },
      auth,
    },
  },
});

export const paymentOp = (destination: string, stroops: string): Json => ({
  source_account: null,
  body: { payment: { destination, asset: "native", amount: stroops } },
});

const txV1 = (source: string, operations: Json[]): Json => ({
  tx: {
    tx: {
      source_account: source, fee: 100, seq_num: "1", cond: "none", memo: "none", operations, ext: "v0",
    },
    signatures: [],
  },
});

const encode = (json: Json): string => xdr.TransactionEnvelope.fromJson(json).toXdr("base64");
export const envelope = (operations: Json[], source = ALICE): string => encode(txV1(source, operations));
export const feeBump = (operations: Json[], source: string, feeSource: string): string =>
  encode({
    tx_fee_bump: {
      tx: { fee_source: feeSource, fee: "400", inner_tx: txV1(source, operations), ext: "v0" },
      signatures: [],
    },
  });

const networkId = (passphrase: string): string => sha256(passphrase);
export const preimageWithAddress = (address: string, root: Json, expiration = 6000, passphrase = PUBLIC): string =>
  xdr.HashIdPreimage.fromJson({
    soroban_authorization_with_address: {
      network_id: networkId(passphrase), nonce: "7", signature_expiration_ledger: expiration, address, invocation: root,
    },
  }).toXdr("base64");
export const legacyPreimage = (root: Json, expiration = 6000): string =>
  xdr.HashIdPreimage.fromJson({
    soroban_authorization: {
      network_id: networkId(PUBLIC), nonce: "7", signature_expiration_ledger: expiration, invocation: root,
    },
  }).toXdr("base64");
