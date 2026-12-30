// One contract with an interface that uses all path types, and one Wasm token.
import type { InvocationView, TokenMetadata } from "../../src/index.ts";
import { readInvocation } from "../../src/index.ts";
import {
  addr, ALICE, APP, APP_HASH, context, document, fnSpec, i128, type Json, optionOf, structSpec, TOKEN, TOKEN_HASH, tupleOf,
  udt, val, vecOf, type World,
} from "./build.ts";

export const INTENT = "Canary intent";
export const LABEL = "Canary label";
export const SECRETS = [INTENT, LABEL];

export const APP_SPEC = [
  structSpec("Order", [["amount", "i128"], ["asset", "address"], ["expires", optionOf("u64")]]),
  structSpec("Pair", [["0", "address"], ["1", "i128"]]),
  structSpec("Memo", [["text", "string"]]),
  fnSpec("memo", [["memo", udt("Memo")]]),
  structSpec("Basket", [["items", vecOf("i128")]]),
  fnSpec("basket", [["basket", udt("Basket")]]),
  fnSpec("grid", [["rows", vecOf(vecOf("i128"))]]),
  fnSpec("one", [["arg", "i128"]]),
  fnSpec("pay", [["user", "address"], ["token", "address"], ["amount", "i128"]]),
  fnSpec("list", [["items", vecOf("i128")]]),
  fnSpec("chain", [["steps", vecOf(tupleOf("address", "i128"))]]),
  fnSpec("pair", [["pair", udt("Pair")]]),
  fnSpec("order", [["order", udt("Order")]]),
  fnSpec("tokens", [["amount", "i128"], ["tokens", vecOf("address")]]),
  ...(["u32", "i32", "u64", "i64", "u128", "i128", "timepoint", "duration", "bool", "address", "muxed_address", "string"] as const)
    .map((type) => fnSpec(`take_${type}`, [["arg", type]])),
];

const TOKEN_SPEC = [
  fnSpec("transfer", [["from", "address"], ["to", "muxed_address"], ["amount", "i128"]]),
  fnSpec("burn", [["from", "address"], ["amount", "i128"]]),
];

export const TOKEN_DOC = document({
  transfer: {
    intent: "Send tokens", auth: ["from"], fields: [
      { path: ["amount"], label: "Amount", format: "amount", token: { self: true } },
      { path: ["to"], label: "Recipient" }, { path: ["from"], label: "From" },
    ],
  },
  burn: { intent: "Burn tokens", auth: ["from"], fields: [{ path: ["amount"], label: "Amount", format: "amount", token: { self: true } }] },
}, TOKEN_HASH);

export const field = (path: Json, more: Record<string, Json> = {}): Json => ({ path, label: LABEL, ...more });

/** A world with the app, whose descriptor holds `functions`, and the token. */
export function world(functions: Record<string, Json> = {}, more: World = {}): World {
  return {
    ...more,
    contracts: {
      [APP]: { kind: "wasm", wasmHash: APP_HASH, spec: APP_SPEC },
      [TOKEN]: { kind: "wasm", wasmHash: TOKEN_HASH, spec: TOKEN_SPEC },
      ...more.contracts,
    },
    descriptors: { [APP_HASH]: document(functions), [TOKEN_HASH]: TOKEN_DOC, ...more.descriptors },
  };
}

/** Calls the app with one function descriptor. */
export function call(functionName: string, args: Json[], fields: Json[], extra: Record<string, Json> = {}, more: World = {}): Promise<InvocationView> {
  const ctx = context(world({ [functionName]: { intent: INTENT, fields, ...extra } }, more));
  return readInvocation({ contract: APP, functionName, args: args.map(val) }, ctx);
}

/** Sends 250000000 raw units of the Wasm token, with the given metadata. */
export function sendToken(tokens: TokenMetadata[], units = 250_000_000n): Promise<InvocationView> {
  return readInvocation(
    { contract: TOKEN, functionName: "transfer", args: [val(addr(ALICE)), val(addr(ALICE)), val(i128(units))] },
    context(world({}, { tokens: { [TOKEN]: tokens } })),
  );
}
