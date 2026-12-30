// A Stellar RPC server that answers from memory. readback-cli and readback-web also use this file in their tests,
// so it does not import Vitest.
import { Address, xdr } from "@stellar/stellar-sdk";
import { type Json, PUBLIC, sha256, val } from "./build.ts";

export interface Params { keys?: string[]; transaction?: string; hash?: string }

/** The smallest Wasm file that has a contract interface. */
export function wasmWithSpec(entries: xdr.ScSpecEntry[], sections = 1): Uint8Array {
  const leb = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...leb(n >>> 7)]);
  const name = new TextEncoder().encode("contractspecv0");
  const payload = entries.flatMap((entry) => [...entry.toXdr()]);
  const section = [0, ...leb(1 + name.length + payload.length), name.length, ...name, ...payload];
  return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...Array.from({ length: sections }, () => section).flat()]);
}

export class FakeLedger {
  readonly requests: { method: string; params: unknown }[] = [];
  readonly results: Record<string, Json> = {}; // function name to the result of a simulated call
  private readonly transactions = new Map<string, object>();
  private readonly entries = new Map<string, { xdr: string; lastModifiedLedgerSeq: number }>();

  private put(key: xdr.LedgerKey, data: Json, ledger: number): void {
    this.entries.set(key.toXdr("base64"), { xdr: xdr.LedgerEntryData.fromJson(data).toXdr("base64"), lastModifiedLedgerSeq: ledger });
  }

  private data(contract: string, key: xdr.ScVal, value: Json, ledger: number): void {
    const durability = xdr.ContractDataDurability.persistent;
    const ledgerKey = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({ contract: new Address(contract).toScAddress(), key, durability }));
    this.put(ledgerKey, { contract_data: { ext: "v0", contract, key: key.toJson() as Json, durability: "persistent", val: value } }, ledger);
  }

  instance(contract: string, executable: Json, ledger = 100, storage: Json = null): this {
    this.data(contract, xdr.ScVal.scvLedgerKeyContractInstance(), { contract_instance: { executable, storage } }, ledger);
    return this;
  }

  tag(owner: string, tag: string, value: Json, ledger = 100): this {
    this.data(owner, xdr.ScVal.scvExecutableTag(tag), value, ledger);
    return this;
  }

  /** Stores a contract. A test that has only the interface of a real contract gives the real hash. */
  code(wasm: Uint8Array, hash = sha256(wasm)): string {
    const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }));
    this.put(key, { contract_code: { ext: "v0", hash, code: Buffer.from(wasm).toString("hex") } }, 50);
    return hash;
  }

  count(method: string, contains = ""): number {
    return this.requests.filter((request) => request.method === method && JSON.stringify(request.params).includes(contains)).length;
  }

  /** Records a transaction that ran, for getTransaction. */
  ran(hash: string, envelopeXdr: string, ledger: number, status: "SUCCESS" | "FAILED"): this {
    this.transactions.set(hash, { status, envelopeXdr, ledger, latestLedger: 1000, applicationOrder: 1, createdAt: "0" });
    return this;
  }

  /** Answers one JSON-RPC request. */
  reply(body: { id: unknown; method: string; params: Params }): object {
    this.requests.push({ method: body.method, params: body.params });
    return { jsonrpc: "2.0", id: body.id, ...this.answer(body.method, body.params) };
  }

  private answer(method: string, params: Params): object {
    if (method === "getLedgerEntries") {
      const entries = (params.keys ?? []).flatMap((key) => {
        const entry = this.entries.get(key);
        return entry ? [{ key, ...entry }] : [];
      });
      return { result: { entries, latestLedger: 1000 } };
    }
    if (method === "getTransaction") return { result: this.transactions.get(params.hash ?? "") ?? { status: "NOT_FOUND", latestLedger: 1000 } };
    if (method === "getNetwork") return { result: { passphrase: PUBLIC, protocolVersion: 25 } };
    if (method === "getLatestLedger") return { result: { id: "0", sequence: 1000, protocolVersion: 25 } };
    if (method === "simulateTransaction") {
      const text = JSON.stringify(xdr.TransactionEnvelope.fromXdr(params.transaction ?? "", "base64").toJson());
      const name = /"function_name":"(\w+)"/.exec(text)?.[1] ?? "";
      const value = this.results[name];
      if (value === undefined) return { result: { error: `no function ${name}`, latestLedger: 1000, events: [] } };
      const transactionData = xdr.SorobanTransactionData.fromJson({
        ext: "v0", resources: { footprint: { read_only: [], read_write: [] }, instructions: 0, disk_read_bytes: 0, write_bytes: 0 }, resource_fee: "0",
      }).toXdr("base64");
      return { result: { latestLedger: 1000, minResourceFee: "0", events: [], transactionData, results: [{ auth: [], xdr: val(value).toXdr("base64") }] } };
    }
    return { error: { code: -32601, message: `method ${method} is not in the fake server` } };
  }
}
