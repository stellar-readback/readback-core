import * as xdr from "@stellar/stellar-sdk/xdr";
import { specFromWasm, wasmHash } from "./spec.ts";
import { type ContractInfo, ReadbackError, type Resolver, type TokenMetadata } from "./types.ts";

/** A token that a person checked. Do not list Stellar assets here: Readback proves those by their hash. */
export interface CuratedToken {
  contract: string;
  symbol: string;
  decimals: number;
}

export interface RpcOptions {
  rpcUrl: string;
  networkPassphrase: string;
  /** The ledger of a transaction that already ran. A contract that changed later is not resolved. */
  asOfLedger?: number;
  curatedTokens?: readonly CuratedToken[];
  /** For tests or a special connection. */
  fetch?: typeof globalThis.fetch;
}

const TIMEOUT_MS = 15_000;
/** An account of zeros. A simulation needs a source account, but the account does not have to exist. */
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

/** One JSON-RPC request. It throws `ReadbackError` with the code `rpc_error`. */
export async function rpcRequest(
  options: Pick<RpcOptions, "rpcUrl" | "fetch">, method: string, params: object,
): Promise<unknown> {
  const send = options.fetch ?? globalThis.fetch;
  let body: unknown;
  try {
    const response = await send(options.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    body = await response.json();
  } catch (cause) {
    throw new ReadbackError("rpc_error", `The RPC server did not give a usable answer to ${method}.`, { cause });
  }
  if (typeof body !== "object" || body === null || !("result" in body)) {
    throw new ReadbackError("rpc_error", `The RPC server refused ${method}.`);
  }
  return body.result;
}

interface LedgerEntry {
  data: xdr.LedgerEntryData;
  changedAt: number;
}

export type Lookup =
  | { status: "found"; envelopeXdr: string; ledger: number; successful: boolean }
  | { status: "not_found" };

/** Finds a transaction that already ran. RPC servers keep only some days of history. */
export async function findTransaction(options: Pick<RpcOptions, "rpcUrl" | "fetch">, hash: string): Promise<Lookup> {
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new ReadbackError("bad_hash", "A transaction hash has 64 hex characters.");
  const result = await rpcRequest(options, "getTransaction", { hash: hash.toLowerCase() }) as {
    status?: unknown; envelopeXdr?: unknown; ledger?: unknown;
  } | null;
  if (typeof result?.envelopeXdr !== "string" || typeof result.ledger !== "number") return { status: "not_found" };
  return { status: "found", envelopeXdr: result.envelopeXdr, ledger: result.ledger, successful: result.status === "SUCCESS" };
}

async function ledgerEntry(options: Pick<RpcOptions, "rpcUrl" | "fetch">, key: xdr.LedgerKey): Promise<LedgerEntry | null> {
  const wanted = key.toXdr("base64");
  const result = await rpcRequest(options, "getLedgerEntries", { keys: [wanted] }) as {
    entries?: { key: string; xdr: string; lastModifiedLedgerSeq: number }[] | null;
  } | null;
  const found = result?.entries?.find((e) => e.key === wanted);
  if (!found) return null;
  const data = xdr.LedgerEntryData.fromXdr(found.xdr, "base64") as xdr.LedgerEntryData;
  return { data, changedAt: Number(found.lastModifiedLedgerSeq) };
}

/** Reads the network passphrase that the RPC server serves. */
export async function fetchNetworkPassphrase(options: Pick<RpcOptions, "rpcUrl" | "fetch">): Promise<string> {
  const result = await rpcRequest(options, "getNetwork", {}) as { passphrase?: unknown } | null;
  if (typeof result?.passphrase !== "string" || result.passphrase.length === 0) {
    throw new ReadbackError("rpc_error", "The RPC server did not return a network passphrase.");
  }
  return result.passphrase;
}

/** The contract code with a Wasm hash, or null when the network does not have it. */
export async function fetchWasm(options: Pick<RpcOptions, "rpcUrl" | "fetch">, hash: string): Promise<Uint8Array | null> {
  const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: xdr.Hash.fromXdr(hash, "hex") as xdr.Hash }));
  const found = await ledgerEntry(options, key);
  if (found?.data.type !== "contractCode") return null;
  const { code } = found.data.contractCode;
  if (wasmHash(code) !== hash.toLowerCase()) {
    throw new ReadbackError("rpc_error", "The RPC server gave contract code that does not match the requested hash.");
  }
  return code;
}

/** Reads contracts and tokens from a Stellar RPC server. It sends contract IDs and ledger keys only. */
export function createRpcResolver(options: RpcOptions): Resolver {
  const specs = new Map<string, Promise<xdr.ScSpecEntry[] | null>>(); // a Wasm hash never changes its content
  const curated = new Map((options.curatedTokens ?? []).map((t) => [t.contract, t]));

  const contractData = async (contract: xdr.ScAddress, key: xdr.ScVal): Promise<{ value: xdr.ScVal; changedAt: number } | null> => {
    const found = await ledgerEntry(options, xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({ contract, key, durability: xdr.ContractDataDurability.persistent }),
    ));
    return found?.data.type === "contractData" ? { value: found.data.contractData.val, changedAt: found.changedAt } : null;
  };

  // `NaN` and a missing sequence count as "changed", because the age is then not known.
  const changedSince = (changedAt: number): boolean =>
    options.asOfLedger !== undefined && !(changedAt <= options.asOfLedger);

  const specOf = (hash: xdr.Hash): Promise<xdr.ScSpecEntry[] | null> => {
    const id = hash.toXdr("hex");
    let found = specs.get(id);
    if (!found) {
      found = fetchWasm(options, id).then((code) => code && specFromWasm(code));
      found.catch(() => specs.delete(id)); // a network error must not stay in the cache
      specs.set(id, found);
    }
    return found;
  };

  const wasm = async (hash: xdr.Hash): Promise<ContractInfo> =>
    ({ kind: "wasm", wasmHash: hash.toXdr("hex"), spec: await specOf(hash) });

  const unresolved: ContractInfo = { kind: "unresolved", reason: "contract_unresolved" };
  const changed: ContractInfo = { kind: "unresolved", reason: "state_changed_since" };

  const contract = async (id: string): Promise<ContractInfo> => {
    const address = xdr.ScAddress.fromJson(id) as xdr.ScAddress;
    const instance = await contractData(address, xdr.ScVal.scvLedgerKeyContractInstance());
    if (instance?.value.type !== "scvContractInstance") return unresolved;
    if (changedSince(instance.changedAt)) return changed;
    const { executable, storage } = instance.value.instance;
    switch (executable.type) {
      case "contractExecutableWasm":
        return wasm(executable.wasmHash);
      case "contractExecutableStellarAsset":
        return { kind: "stellar_asset", asset: assetName(storage) ?? "" };
      case "contractExecutableExternalRef": {
        // CAP-85: another contract holds the Wasm hash.
        const { executableOwner, tag } = executable.externalRef;
        const held = await contractData(executableOwner, xdr.ScVal.scvExecutableTag(tag));
        if (held?.value.type !== "scvBytes") return unresolved;
        if (changedSince(held.changedAt)) return changed;
        const bytes = held.value.bytes.toXdrObject();
        return bytes.length === 32 ? wasm(new xdr.Hash(bytes)) : unresolved;
      }
      default:
        return unresolved;
    }
  };

  const call = async (id: string, functionName: string): Promise<xdr.ScVal | null> => {
    const envelope = xdr.TransactionEnvelope.fromJson({
      tx: {
        tx: {
          source_account: NOBODY, fee: 100, seq_num: "1", cond: "none", memo: "none", ext: "v0",
          operations: [{
            source_account: null,
            body: {
              invoke_host_function: {
                host_function: { invoke_contract: { contract_address: id, function_name: functionName, args: [] } },
                auth: [],
              },
            },
          }],
        },
        signatures: [],
      },
    });
    const result = await rpcRequest(options, "simulateTransaction", { transaction: envelope.toXdr("base64") }) as {
      results?: { xdr?: string }[];
    };
    const value = result.results?.[0]?.xdr;
    return value === undefined ? null : xdr.ScVal.fromXdr(value, "base64") as xdr.ScVal;
  };

  const token = async (id: string): Promise<TokenMetadata[]> => {
    const sources: TokenMetadata[] = [];
    const known = curated.get(id);
    if (known) sources.push({ decimals: known.decimals, symbol: known.symbol, source: "curated" });
    // A contract can give other values now than at the time of an old transaction.
    if (options.asOfLedger !== undefined && (await contract(id)).kind === "unresolved") return sources;
    const [decimalsResult, symbolResult] = await Promise.allSettled([
      call(id, "decimals"),
      call(id, "symbol"),
    ]);
    // Without the scale the amount is a raw number. The reader must know that a failed request is the cause.
    if (decimalsResult.status === "rejected" && sources.length === 0) {
      const cause: unknown = decimalsResult.reason;
      throw cause instanceof ReadbackError
        ? cause
        : new ReadbackError("rpc_error", "The RPC server did not answer the token metadata request.", { cause });
    }
    const decimals = decimalsResult.status === "fulfilled" ? decimalsResult.value : null;
    const symbol = symbolResult.status === "fulfilled" ? symbolResult.value : null;
    const scale = decimals?.type === "scvU32" ? decimals.u32 : null;
    const name = symbol?.type === "scvString" ? symbol.str : symbol?.type === "scvSymbol" ? symbol.sym : null;
    // `toJson` writes unsafe bytes as escapes. If it changes the text, keep a character that fails the symbol rule.
    const text = name === null ? null : name.toJson() === name.toString() ? name.toString() : "\u0000";
    if (scale !== null || text !== null) sources.push({ decimals: scale, symbol: text, source: "contract" });
    return sources;
  };

  return { contract, token };
}

/** The asset name in the METADATA of a Stellar Asset Contract. Readback checks its hash later. */
function assetName(storage: xdr.ScMapEntry[] | null): string | null {
  const metadata = storage?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toString() === "METADATA")?.val;
  if (metadata?.type !== "scvMap") return null;
  const name = metadata.map?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toString() === "name")?.val;
  return name?.type === "scvString" ? name.str.toString() : null;
}
