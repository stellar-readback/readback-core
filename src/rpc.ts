import * as xdr from "@stellar/stellar-sdk/xdr";
import { specFromWasm, wasmHash } from "./spec.ts";
import { type ContractInfo, ReadbackError, type Resolver, type TokenMetadata } from "./types.ts";

/** A token that a person checked. Do not list Stellar assets here: Readback proves those by their hash. */
export interface CuratedToken {
  contract: string;
  symbol: string;
  decimals: number;
}

/**
 * Optional cache for decoded Wasm contract specs, keyed by 64-character lowercase SHA-256 Wasm hash.
 * Sound to share across readings because a Wasm hash is content-addressed and immutable.
 */
export interface WasmSpecCache {
  get(wasmHash: string): xdr.ScSpecEntry[] | null | undefined | Promise<xdr.ScSpecEntry[] | null | undefined>;
  set(wasmHash: string, spec: xdr.ScSpecEntry[] | null): void | Promise<void>;
}

/** Creates a bounded in-memory LRU cache for immutable Wasm contract specs. */
export function createMemorySpecCache(maxEntries = 256): WasmSpecCache {
  const limit = Math.max(1, Math.floor(maxEntries));
  const store = new Map<string, xdr.ScSpecEntry[] | null>();
  return {
    get(hash: string): xdr.ScSpecEntry[] | null | undefined {
      const key = hash.toLowerCase();
      if (!store.has(key)) return undefined;
      const value = store.get(key) ?? null;
      store.delete(key);
      store.set(key, value);
      return value;
    },
    set(hash: string, spec: xdr.ScSpecEntry[] | null): void {
      const key = hash.toLowerCase();
      store.delete(key);
      store.set(key, spec);
      if (store.size > limit) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
    },
  };
}

export interface RpcOptions {
  rpcUrl: string;
  networkPassphrase: string;
  /** The ledger of a transaction that already ran. A contract that changed later is not resolved. */
  asOfLedger?: number;
  curatedTokens?: readonly CuratedToken[];
  /** Optional shared cache for immutable Wasm contract specs (`wasmHash -> ScSpecEntry[] | null`). */
  specCache?: WasmSpecCache;
  /** For tests or a special connection. */
  fetch?: typeof globalThis.fetch;
  /** Cancels in-flight RPC requests when aborted, throwing ReadbackError with code "aborted". */
  signal?: AbortSignal;
}

type RequestOptions = Pick<RpcOptions, "rpcUrl" | "fetch" | "signal">;

const TIMEOUT_MS = 15_000;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const MAX_RETRY_AFTER_MS = 3_000;
const DEFAULT_RETRY_DELAY_MS = 250;
/** Maximum ledger keys per getLedgerEntries batch request. */
const BATCH_SIZE = 200;
/** An account of zeros. A simulation needs a source account, but the account does not have to exist. */
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ReadbackError("aborted", "Reading was cancelled.", { cause: signal.reason });
}

function parseRetryAfter(header: string | null): number {
  if (!header) return DEFAULT_RETRY_DELAY_MS;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.min(MAX_RETRY_AFTER_MS, Number(trimmed) * 1000);
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, dateMs - Date.now()));
  }
  return DEFAULT_RETRY_DELAY_MS;
}

function waitForRetry(ms: number, signal?: AbortSignal): Promise<void> {
  checkAborted(signal);
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new ReadbackError("aborted", "Reading was cancelled.", { cause: signal?.reason }));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** One JSON-RPC request. Retries once on 429/502/503/504 within the shared timeout. */
export async function rpcRequest(
  options: RequestOptions, method: string, params: object,
): Promise<unknown> {
  checkAborted(options.signal);
  const send = options.fetch ?? globalThis.fetch;
  const deadline = Date.now() + TIMEOUT_MS;
  let body: unknown;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      checkAborted(options.signal);
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error("Timed out");
      const signal = options.signal
        ? AbortSignal.any([AbortSignal.timeout(remaining), options.signal])
        : AbortSignal.timeout(remaining);
      const response = await send(options.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal,
      });
      if (response.ok) {
        body = await response.json();
        break;
      }
      if (attempt === 0 && RETRYABLE_STATUSES.has(response.status)) {
        const delayMs = parseRetryAfter(response.headers.get("retry-after"));
        const remainingForWait = deadline - Date.now();
        if (remainingForWait <= 0) throw new Error(`HTTP ${response.status}`);
        await waitForRetry(Math.min(delayMs, remainingForWait), options.signal);
        if (deadline - Date.now() <= 0) throw new Error(`HTTP ${response.status}`);
        continue;
      }
      throw new Error(`HTTP ${response.status}`);
    }
  } catch (cause) {
    if (cause instanceof ReadbackError && cause.code === "aborted") throw cause;
    if (options.signal?.aborted) throw new ReadbackError("aborted", "Reading was cancelled.", { cause });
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
export async function findTransaction(options: RequestOptions, hash: string): Promise<Lookup> {
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new ReadbackError("bad_hash", "A transaction hash has 64 hex characters.");
  const result = await rpcRequest(options, "getTransaction", { hash: hash.toLowerCase() }) as {
    status?: unknown; envelopeXdr?: unknown; ledger?: unknown;
  } | null;
  if (typeof result?.envelopeXdr !== "string" || typeof result.ledger !== "number") return { status: "not_found" };
  return { status: "found", envelopeXdr: result.envelopeXdr, ledger: result.ledger, successful: result.status === "SUCCESS" };
}

function decodeEntry(text: string, changedAt: unknown): LedgerEntry | ReadbackError {
  try {
    return { data: xdr.LedgerEntryData.fromXdr(text, "base64") as xdr.LedgerEntryData, changedAt: Number(changedAt) };
  } catch (cause) {
    return new ReadbackError("rpc_error", "The RPC server gave a ledger entry that cannot be read.", { cause });
  }
}

/**
 * Fetches multiple ledger entries in batched `getLedgerEntries` requests (up to 200 keys per request).
 * An entry that cannot be read is an error in the map, so that it does not affect the other entries.
 */
async function ledgerEntries(options: RequestOptions, keys: xdr.LedgerKey[]): Promise<Map<string, LedgerEntry | ReadbackError>> {
  const unique = [...new Set(keys.map((key) => key.toXdr("base64")))];
  const entries = new Map<string, LedgerEntry | ReadbackError>();
  for (let i = 0; i < unique.length; i += BATCH_SIZE) {
    checkAborted(options.signal);
    const chunk = unique.slice(i, i + BATCH_SIZE);
    const result = await rpcRequest(options, "getLedgerEntries", { keys: chunk }) as {
      entries?: { key: string; xdr: string; lastModifiedLedgerSeq: number }[] | null;
    } | null;
    for (const found of result?.entries ?? []) {
      entries.set(found.key, decodeEntry(found.xdr, found.lastModifiedLedgerSeq));
    }
  }
  return entries;
}

async function ledgerEntry(options: RequestOptions, key: xdr.LedgerKey): Promise<LedgerEntry | null> {
  const found = (await ledgerEntries(options, [key])).get(key.toXdr("base64"));
  if (found instanceof ReadbackError) throw found;
  return found ?? null;
}

/** Reads the network passphrase that the RPC server serves. */
export async function fetchNetworkPassphrase(options: RequestOptions): Promise<string> {
  const result = await rpcRequest(options, "getNetwork", {}) as { passphrase?: unknown } | null;
  if (typeof result?.passphrase !== "string" || result.passphrase.length === 0) {
    throw new ReadbackError("rpc_error", "The RPC server did not return a network passphrase.");
  }
  return result.passphrase;
}

/** Reads the latest ledger sequence number from the RPC server. */
export async function fetchLatestLedger(options: RequestOptions): Promise<number> {
  const result = await rpcRequest(options, "getLatestLedger", {}) as { sequence?: unknown } | null;
  if (typeof result?.sequence !== "number" || !Number.isInteger(result.sequence) || result.sequence <= 0) {
    throw new ReadbackError("rpc_error", "The RPC server did not return a latest ledger sequence.");
  }
  return result.sequence;
}

function contractCodeKey(hash: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: xdr.Hash.fromXdr(hash, "hex") as xdr.Hash }));
}

function verifiedWasm(found: LedgerEntry | ReadbackError | undefined, hash: string): Uint8Array | null {
  if (found instanceof ReadbackError) throw found;
  if (found?.data.type !== "contractCode") return null;
  const { code } = found.data.contractCode;
  if (wasmHash(code) !== hash.toLowerCase()) {
    throw new ReadbackError("rpc_error", "The RPC server gave contract code that does not match the requested hash.");
  }
  return code;
}

/** The contract code with a Wasm hash, or null when the network does not have it. */
export async function fetchWasm(options: RequestOptions, hash: string): Promise<Uint8Array | null> {
  const found = await ledgerEntry(options, contractCodeKey(hash));
  return verifiedWasm(found ?? undefined, hash);
}

/** Reads contracts and tokens from a Stellar RPC server. It sends contract IDs and ledger keys only. */
export function createRpcResolver(options: RpcOptions): Resolver {
  const specs = new Map<string, Promise<xdr.ScSpecEntry[] | null>>(); // a Wasm hash never changes its content
  const curated = new Map((options.curatedTokens ?? []).map((t) => [t.contract, t]));
  const externalCache = options.specCache;

  const readExternalCache = async (hash: string): Promise<xdr.ScSpecEntry[] | null | undefined> => {
    if (!externalCache) return undefined;
    try {
      return await externalCache.get(hash);
    } catch {
      return undefined;
    }
  };

  const writeExternalCache = (hash: string, spec: xdr.ScSpecEntry[] | null): void => {
    if (!externalCache) return;
    try {
      const pending = externalCache.set(hash, spec);
      if (pending instanceof Promise) pending.catch(() => {});
    } catch {
      // Cache errors must never interrupt transaction reading.
    }
  };

  const instanceKey = (address: xdr.ScAddress, key: xdr.ScVal): xdr.LedgerKey =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({ contract: address, key, durability: xdr.ContractDataDurability.persistent }),
    );

  // `NaN` and a missing sequence count as "changed", because the age is then not known.
  const changedSince = (changedAt: number): boolean =>
    options.asOfLedger !== undefined && !(changedAt <= options.asOfLedger);

  const specOf = (hash: string): Promise<xdr.ScSpecEntry[] | null> => {
    let found = specs.get(hash);
    if (!found) {
      found = (async () => {
        const cached = await readExternalCache(hash);
        if (cached !== undefined) return cached;
        const code = await fetchWasm(options, hash);
        const spec = code && specFromWasm(code);
        writeExternalCache(hash, spec);
        return spec;
      })();
      found.catch(() => specs.delete(hash)); // a network error must not stay in the cache
      specs.set(hash, found);
    }
    return found;
  };

  const unresolved: ContractInfo = { kind: "unresolved", reason: "contract_unresolved" };
  const changed: ContractInfo = { kind: "unresolved", reason: "state_changed_since" };

  /**
   * Resolves many contracts at once using batched `getLedgerEntries` requests. A failed request throws.
   * A bad entry in an answer is an error for its own contract only.
   */
  const resolveAll = async (ids: string[]): Promise<Map<string, ContractInfo | ReadbackError>> => {
    checkAborted(options.signal);
    const unique = [...new Set(ids)];
    const results = new Map<string, ContractInfo | ReadbackError>();
    if (unique.length === 0) return results;

    // 1. Fetch all contract instances in batched getLedgerEntries requests.
    const keyById = new Map<string, string>();
    const instanceKeys: xdr.LedgerKey[] = [];
    for (const id of unique) {
      const address = xdr.ScAddress.fromJson(id) as xdr.ScAddress;
      const key = instanceKey(address, xdr.ScVal.scvLedgerKeyContractInstance());
      keyById.set(id, key.toXdr("base64"));
      instanceKeys.push(key);
    }
    const fetchedInstances = await ledgerEntries(options, instanceKeys);

    const pendingWasm = new Map<string, string>();
    const pendingExternal = new Map<string, { key: xdr.LedgerKey; keyB64: string }>();
    for (const id of unique) {
      const entry = fetchedInstances.get(keyById.get(id) ?? "");
      if (entry instanceof ReadbackError) {
        results.set(id, entry);
        continue;
      }
      if (entry?.data.type !== "contractData") {
        results.set(id, unresolved);
        continue;
      }
      const value = entry.data.contractData.val;
      if (value.type !== "scvContractInstance") {
        results.set(id, unresolved);
        continue;
      }
      if (changedSince(entry.changedAt)) {
        results.set(id, changed);
        continue;
      }
      const { executable, storage } = value.instance;
      switch (executable.type) {
        case "contractExecutableWasm":
          pendingWasm.set(id, executable.wasmHash.toXdr("hex"));
          break;
        case "contractExecutableStellarAsset":
          results.set(id, { kind: "stellar_asset", asset: assetName(storage) ?? "" });
          break;
        case "contractExecutableExternalRef": {
          // CAP-85: another contract holds the Wasm hash.
          const { executableOwner, tag } = executable.externalRef;
          const tagKey = instanceKey(executableOwner, xdr.ScVal.scvExecutableTag(tag));
          pendingExternal.set(id, { key: tagKey, keyB64: tagKey.toXdr("base64") });
          break;
        }
        default:
          results.set(id, unresolved);
      }
    }

    // 2. Fetch any CAP-85 external executable tag entries in one batch.
    if (pendingExternal.size > 0) {
      const fetchedTags = await ledgerEntries(options, [...pendingExternal.values()].map((item) => item.key));
      for (const [id, { keyB64 }] of pendingExternal) {
        const entry = fetchedTags.get(keyB64);
        if (entry instanceof ReadbackError) {
          results.set(id, entry);
          continue;
        }
        if (entry?.data.type !== "contractData" || entry.data.contractData.val.type !== "scvBytes") {
          results.set(id, unresolved);
          continue;
        }
        if (changedSince(entry.changedAt)) {
          results.set(id, changed);
          continue;
        }
        const bytes = entry.data.contractData.val.bytes.toXdrObject();
        if (bytes.length !== 32) {
          results.set(id, unresolved);
          continue;
        }
        pendingWasm.set(id, new xdr.Hash(bytes).toXdr("hex"));
      }
    }

    // 3. Batch-fetch all uncached Wasm code entries, verifying each hash against the returned bytes.
    const badCode = new Map<string, ReadbackError>();
    const uniqueHashes = [...new Set(pendingWasm.values())];
    const uncachedHashes: string[] = [];
    for (const hash of uniqueHashes) {
      if (specs.has(hash)) continue;
      const cached = await readExternalCache(hash);
      if (cached !== undefined) {
        specs.set(hash, Promise.resolve(cached));
      } else {
        uncachedHashes.push(hash);
      }
    }
    if (uncachedHashes.length > 0) {
      const codeKeys = uncachedHashes.map((hash) => ({ hash, key: contractCodeKey(hash) }));
      const fetchedCode = await ledgerEntries(options, codeKeys.map((item) => item.key));
      for (const { hash, key } of codeKeys) {
        try {
          const code = verifiedWasm(fetchedCode.get(key.toXdr("base64")), hash);
          const spec = code && specFromWasm(code);
          specs.set(hash, Promise.resolve(spec));
          writeExternalCache(hash, spec);
        } catch (error) {
          if (!(error instanceof ReadbackError)) throw error;
          badCode.set(hash, error); // not in the cache, so that a later read asks again
        }
      }
    }

    for (const [id, hash] of pendingWasm) {
      results.set(id, badCode.get(hash) ?? { kind: "wasm", wasmHash: hash, spec: await specOf(hash) });
    }
    return results;
  };

  /** A contract with a bad entry is not in the map. The caller then asks for it with `contract()`, which gives the error. */
  const contracts = async (ids: string[]): Promise<Map<string, ContractInfo>> => {
    const good = new Map<string, ContractInfo>();
    for (const [id, info] of await resolveAll(ids)) {
      if (!(info instanceof ReadbackError)) good.set(id, info);
    }
    return good;
  };

  const contract = async (id: string): Promise<ContractInfo> => {
    const info = (await resolveAll([id])).get(id) ?? unresolved;
    if (info instanceof ReadbackError) throw info;
    return info;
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
    checkAborted(options.signal);
    const sources: TokenMetadata[] = [];
    const known = curated.get(id);
    if (known) sources.push({ decimals: known.decimals, symbol: known.symbol, source: "curated" });
    // A contract can give other values now than at the time of an old transaction.
    if (options.asOfLedger !== undefined && (await contract(id)).kind === "unresolved") return sources;
    const [decimalsResult, symbolResult] = await Promise.allSettled([
      call(id, "decimals"),
      call(id, "symbol"),
    ]);
    if (options.signal?.aborted) throw new ReadbackError("aborted", "Reading was cancelled.", { cause: options.signal.reason });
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

  return { contract, contracts, token };
}

/** The asset name in the METADATA of a Stellar Asset Contract. Readback checks its hash later. */
function assetName(storage: xdr.ScMapEntry[] | null): string | null {
  const metadata = storage?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toString() === "METADATA")?.val;
  if (metadata?.type !== "scvMap") return null;
  const name = metadata.map?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toString() === "name")?.val;
  return name?.type === "scvString" ? name.str.toString() : null;
}
