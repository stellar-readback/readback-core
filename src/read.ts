import * as xdr from "@stellar/stellar-sdk/xdr";
import { readConditions } from "./conditions.ts";
import { readDelegates } from "./delegates.ts";
import {
  type CompiledField, type CompiledFunction, compileNamedFunction, parseDescriptor,
} from "./descriptor.ts";
import { formatAmount, formatDuration, formatPercent, formatTimestamp } from "./formats.ts";
import { measureGaps } from "./gaps.ts";
import { explainOperation, type OperationReason } from "./operations/index.ts";
import { underlyingAddress } from "./operations/shared.ts";
import { en } from "./phrases.ts";
import { builtInFunction, networkId, SAC_DECIMALS, type VerifiedAsset, verifyAsset } from "./sac.ts";
import { type SourceAnswer, trySource } from "./sources.ts";
import { indexSpec, type SpecIndex, wasmHash } from "./spec.ts";
import {
  type AuthEntryView, type AuthNodeView, type ContractInfo, type CreationView, type DescriptorDocument,
  type InvocationView, type Line, type OperationView, ReadbackError, type ReadContext, type ReasonCode,
  type TokenMetadata, type TransactionView,
} from "./types.ts";
import { extremeOf, follow, hasForm, integerOf, plainAddress, rawValue } from "./values.ts";

interface Call {
  contract: string;
  functionName: string;
  args: xdr.ScVal[];
}

/** Where a call comes from. An authorization node must also name the authorizer. */
type Role = { kind: "host" } | { kind: "node"; authorizer: string };

/** Stops the description of a call. The call is then shown raw. */
class NotDescribed extends Error {
  readonly reason: ReasonCode;
  constructor(reason: ReasonCode) {
    super(reason);
    this.reason = reason;
  }
}

interface Token {
  decimals: number | null;
  symbol: string | null;
  issuer: string | null;
  decimalsUnverified: boolean;
  symbolUnverified: boolean;
  failed: boolean;
}

type Resolved =
  | { kind: "wasm"; hash: string; spec: SpecIndex | null }
  | { kind: "asset"; asset: VerifiedAsset | null }
  | { kind: "unresolved"; reason: ReasonCode };

const MAX_DECIMALS = 38;
const MAX_SYMBOL = 32;
const DEFAULT_MAX_CONTRACTS = 200;
const EMPTY_SPEC: SpecIndex = { functions: new Map(), structs: new Map() };

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw aborted(signal.reason);
}

function aborted(cause?: unknown): ReadbackError {
  return new ReadbackError("aborted", "Reading was cancelled.", { cause });
}

function isAbortedError(error: unknown, signal?: AbortSignal): boolean {
  return (error instanceof ReadbackError && error.code === "aborted") || Boolean(signal?.aborted);
}

/** The error to throw for a call that was cancelled, or null when it failed for another reason. */
function cancellation(error: unknown, signal?: AbortSignal): ReadbackError | null {
  if (!isAbortedError(error, signal)) return null;
  return error instanceof ReadbackError && error.code === "aborted" ? error : aborted(error);
}

/** One read. It asks the resolver and the descriptor source only one time for each item. */
class Reader {
  private readonly ctx: ReadContext;
  private readonly contracts = new Map<string, Promise<Resolved>>();
  private readonly documents = new Map<string, Promise<DescriptorDocument | "invalid" | "failed" | null>>();
  private readonly tokens = new Map<string, Promise<SourceAnswer<TokenMetadata[]>>>();

  constructor(ctx: ReadContext) {
    this.ctx = ctx;
  }

  private once<T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
    let found = cache.get(key);
    if (!found) {
      found = make();
      cache.set(key, found);
    }
    return found;
  }

  private toResolved(contract: string, info: ContractInfo): Resolved {
    if (info.kind === "wasm") return { kind: "wasm", hash: info.wasmHash, spec: info.spec && indexSpec(info.spec) };
    if (info.kind === "stellar_asset") {
      return { kind: "asset", asset: verifyAsset(info.asset, contract, this.ctx.networkPassphrase) };
    }
    return info;
  }

  /**
   * Enforces `maxContracts` across the unique contracts of a transaction or permission, and prefetches
   * allowed contracts in batches when the resolver implements `contracts()`.
   */
  async prepare(contractIds: string[]): Promise<void> {
    throwIfAborted(this.ctx.signal);
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const id of contractIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push(id);
    }
    const limit = Math.max(0, this.ctx.maxContracts ?? DEFAULT_MAX_CONTRACTS);
    const allowed = unique.slice(0, limit);
    for (const overflow of unique.slice(limit)) {
      this.contracts.set(overflow, Promise.resolve({ kind: "unresolved", reason: "too_many_contracts" }));
    }
    if (allowed.length === 0 || !this.ctx.resolver.contracts) return;
    try {
      const batch = await this.ctx.resolver.contracts(allowed);
      throwIfAborted(this.ctx.signal);
      for (const id of allowed) {
        const info = batch.get(id);
        if (info) this.contracts.set(id, Promise.resolve(this.toResolved(id, info)));
      }
    } catch (error) {
      const cancelled = cancellation(error, this.ctx.signal);
      if (cancelled) throw cancelled;
      for (const id of allowed) {
        this.contracts.set(id, Promise.resolve({ kind: "unresolved", reason: "contract_source_failed" }));
      }
    }
  }

  private resolve(contract: string): Promise<Resolved> {
    throwIfAborted(this.ctx.signal);
    return this.once(this.contracts, contract, async () => {
      throwIfAborted(this.ctx.signal);
      let info: ContractInfo;
      try {
        info = await this.ctx.resolver.contract(contract);
      } catch (error) {
        const cancelled = cancellation(error, this.ctx.signal);
        if (cancelled) throw cancelled;
        return { kind: "unresolved", reason: "contract_source_failed" };
      }
      throwIfAborted(this.ctx.signal);
      return this.toResolved(contract, info);
    });
  }

  private document(hash: string): Promise<DescriptorDocument | "invalid" | "failed" | null> {
    return this.once(this.documents, hash, async () => {
      const answer = await trySource(() => this.ctx.descriptors.find(hash));
      if (!answer.answered) return "failed";
      if (answer.value === null) return null;
      const parsed = parseDescriptor(answer.value);
      if (!parsed.ok) return "invalid";
      return parsed.document.wasm_hashes.includes(hash) ? parsed.document : null;
    });
  }

  /** The rule that applies to a call: a built-in rule or a valid function descriptor. */
  private async ruleFor(call: Call): Promise<{ rule: CompiledFunction; spec: SpecIndex; asset: VerifiedAsset | null }> {
    const resolved = await this.resolve(call.contract);
    if (resolved.kind === "unresolved") throw new NotDescribed(resolved.reason);
    if (resolved.kind === "asset") {
      if (!resolved.asset) throw new NotDescribed("asset_mismatch");
      const rule = builtInFunction(call.functionName);
      if (!rule) throw new NotDescribed("sac_function_not_covered");
      return { rule, spec: EMPTY_SPEC, asset: resolved.asset };
    }
    const document = await this.document(resolved.hash);
    if (document === "failed") throw new NotDescribed("descriptor_source_failed");
    if (document === "invalid") throw new NotDescribed("invalid_descriptor");
    if (!document || !Object.hasOwn(document.functions, call.functionName)) throw new NotDescribed("no_descriptor");
    if (!resolved.spec) throw new NotDescribed("spec_missing");
    const result = compileNamedFunction(document, call.functionName, resolved.spec);
    if (!result.ok) throw new NotDescribed("invalid_descriptor");
    return { rule: result.compiled, spec: resolved.spec, asset: null };
  }

  /** Scale and symbol of a token (SEP 3.1 and 5.3). */
  private async token(id: string): Promise<Token> {
    const unknown: Token = {
      decimals: null, symbol: null, issuer: null, decimalsUnverified: false, symbolUnverified: false, failed: false,
    };
    const resolved = await this.resolve(id);
    if (resolved.kind === "asset") {
      // The code and issuer of a Stellar asset cannot come from another source.
      return resolved.asset
        ? { ...unknown, decimals: SAC_DECIMALS, symbol: resolved.asset.code, issuer: resolved.asset.issuer }
        : unknown;
    }
    const answer = await this.once(this.tokens, id, () => trySource(() => this.ctx.resolver.token(id)));
    if (!answer.answered) return { ...unknown, failed: true };
    const ordered = [...answer.value].sort((a, b) => Number(a.source === "contract") - Number(b.source === "contract"));
    if (new Set(ordered.map((s) => s.decimals).filter((d) => d !== null)).size > 1) throw new NotDescribed("decimals_disagree");
    if (ordered.some((s) => s.symbol !== null && !/^[\x20-\x7e]+$/.test(s.symbol))) throw new NotDescribed("bad_symbol");

    const scaleSource = ordered.find((s) => s.decimals !== null);
    const nameSource = ordered.find((s) => s.symbol !== null);
    const decimals = scaleSource?.decimals ?? null;
    const symbol = nameSource?.symbol ?? null;
    return {
      decimals: decimals !== null && Number.isInteger(decimals) && decimals >= 0 && decimals <= MAX_DECIMALS ? decimals : null,
      symbol: symbol !== null && symbol.length > MAX_SYMBOL ? `${symbol.slice(0, MAX_SYMBOL)}…` : symbol,
      issuer: null,
      decimalsUnverified: scaleSource?.source === "contract",
      symbolUnverified: nameSource?.source === "contract",
      failed: false,
    };
  }

  private async amount(label: string, value: bigint, tokenId: string, contract: string): Promise<Line> {
    const token = await this.token(tokenId);
    if (token.decimals === null) {
      // The contract of the call is always shown. Another token must be named here.
      const name = token.symbol === null && tokenId !== contract ? ` ${tokenId}` : "";
      const line: Line = { label, value: `${value} (raw units)${name}`, unscaled: true, tokenContract: tokenId };
      if (token.failed) line.tokenFailed = true;
      return line;
    }
    const unit = token.symbol === null ? tokenId : token.issuer === null ? token.symbol : `${token.symbol}:${token.issuer}`;
    const line: Line = { label, value: `${formatAmount(value, token.decimals)} ${unit}`, tokenContract: tokenId };
    if (token.decimalsUnverified || token.symbolUnverified) line.unverified = true;
    return line;
  }

  private async field(field: CompiledField, value: xdr.ScVal | null, tokenId: string, contract: string): Promise<Line> {
    const { label } = field;
    if (field.format === null) return { label, value: value === null ? '"void"' : rawValue(value) };
    if (field.format === "bool") {
      return { label, value: value?.type === "scvBool" && value.b ? field.whenTrue : field.whenFalse };
    }
    const integer = value === null ? null : integerOf(value);
    if (integer === null) throw new NotDescribed("argument_mismatch");
    switch (field.format) {
      case "amount":
        return { ...await this.amount(label, integer, tokenId, contract), ...(value === null ? {} : extremeOf(value)) };
      case "percent":
        return { label, value: formatPercent(integer, field.decimals) };
      case "duration":
        return { label, value: formatDuration(integer) };
      case "timestamp": {
        const time = formatTimestamp(integer);
        if (time === null) throw new NotDescribed("bad_timestamp");
        return { label, value: time };
      }
      case "enum": {
        const phrase = field.values.get(integer.toString());
        if (phrase === undefined) throw new NotDescribed("enum_unlisted");
        return { label, value: phrase };
      }
    }
  }

  private async describe(call: Call, role: Role): Promise<InvocationView> {
    const { rule, spec, asset } = await this.ruleFor(call);
    if (role.kind === "node" && !rule.auth) throw new NotDescribed("no_auth_path");

    // The argument check (SEP 4.4)
    const mismatch = (): NotDescribed => new NotDescribed("argument_mismatch");
    if (call.args.length !== rule.inputs.length) throw mismatch();
    const shown: { field: CompiledField; value: xdr.ScVal | null; tokenId: string }[] = [];
    let skipped = 0;
    for (const field of rule.fields) {
      const walk = follow(field.path, rule.inputs, call.args, spec);
      if (walk.found === "outside") {
        skipped++;
        continue;
      }
      if (walk.found === "mismatch" || !hasForm(field.path.end, walk.value)) throw mismatch();
      let tokenId = call.contract;
      if (field.token !== null && field.token !== "self") {
        const end = follow(field.token, rule.inputs, call.args, spec);
        const id = end.found === "value" ? plainAddress(end.value, "contract") : null;
        if (id === null) throw mismatch();
        tokenId = id;
      }
      shown.push({ field, value: walk.value, tokenId });
    }
    let authAddress: string | undefined;
    if (rule.auth) {
      const end = follow(rule.auth, rule.inputs, call.args, spec);
      const address = end.found === "value" ? plainAddress(end.value) : null;
      if (address === null) throw mismatch();
      if (role.kind === "node" && address !== role.authorizer) throw new NotDescribed("not_authorizer");
      authAddress = address;
    }

    const fields: Line[] = [];
    for (const item of shown) fields.push(await this.field(item.field, item.value, item.tokenId, call.contract));
    const listed = new Set(rule.fields.map((f) => f.path.steps[0]));
    const paths = rule.fields.flatMap((f) => (f.token === null || f.token === "self" ? [f.path] : [f.path, f.token]));
    const gaps = measureGaps(paths, rule.inputs, call.args, spec, listed, skipped);
    return {
      contract: call.contract,
      functionName: call.functionName,
      raw: rawLines(call.args, rule.inputs.map((i) => i.name)),
      ...(asset ? { assetLabel: asset.label } : {}),
      described: true,
      intent: rule.intent,
      fields,
      omitted: gaps.omitted,
      ...(gaps.unshownItems > 0 ? { unshownItems: gaps.unshownItems } : {}),
      ...(gaps.unshownMembers > 0 ? { unshownMembers: gaps.unshownMembers } : {}),
      ...(gaps.outsideFields > 0 ? { outsideFields: gaps.outsideFields } : {}),
      ...(authAddress === undefined ? {} : { authAddress }),
    };
  }

  /** The raw view (SEP 6). Only the host invocation can use the names of the interface. */
  private async raw(call: Call, reason: ReasonCode, host: boolean): Promise<InvocationView> {
    let names: string[] = [];
    if (host) {
      const resolved = await this.resolve(call.contract);
      const found = resolved.kind === "wasm" ? resolved.spec?.functions.get(call.functionName) : undefined;
      if (found?.length === 1) names = (found[0] ?? []).map((i) => i.name);
    }
    return {
      contract: call.contract,
      functionName: call.functionName,
      raw: rawLines(call.args, names),
      described: false,
      reason,
      reasonText: en.reasons[reason] ?? reason,
    };
  }

  async invocation(call: Call, role: Role): Promise<InvocationView> {
    throwIfAborted(this.ctx.signal);
    try {
      return await this.describe(call, role);
    } catch (error) {
      if (error instanceof NotDescribed) return this.raw(call, error.reason, role.kind === "host");
      throw error;
    }
  }

  /** The tree of an authorization entry. With `rawReason`, no node is described. */
  async tree(
    invocation: xdr.SorobanAuthorizedInvocation, authorizer: string | null, rawReason?: ReasonCode,
  ): Promise<AuthNodeView> {
    throwIfAborted(this.ctx.signal);
    const fn = invocation.function;
    let view: InvocationView | CreationView;
    if (fn.type === "sorobanAuthorizedFunctionTypeContractFn") {
      const call = callOf(fn.contractFn);
      view = rawReason === undefined && authorizer !== null
        ? await this.invocation(call, { kind: "node", authorizer })
        : await this.raw(call, rawReason ?? "unsupported_credentials", false);
    } else {
      view = { kind: "creation", raw: creationLines(fn.value) };
    }
    const children: AuthNodeView[] = [];
    for (const child of invocation.subInvocations) children.push(await this.tree(child, authorizer, rawReason));
    return { invocation: view, children };
  }

  async entry(entry: xdr.SorobanAuthorizationEntry, sourceAccount: string): Promise<AuthEntryView> {
    const { credentials, rootInvocation } = entry;
    const signed = (
      kind: AuthEntryView["credentials"], address: xdr.SorobanAddressCredentials,
    ): Omit<AuthEntryView, "root"> & { authorizer: string } => ({
      credentials: kind,
      authorizer: String(address.address.toJson()),
      expirationLedger: address.signatureExpirationLedger,
      addressNotSigned: false,
    });
    switch (credentials.type) {
      case "sorobanCredentialsSourceAccount":
        return {
          credentials: "source_account", authorizer: sourceAccount, expirationLedger: null, addressNotSigned: false,
          root: await this.tree(rootInvocation, sourceAccount),
        };
      case "sorobanCredentialsAddressV2": {
        const head = signed("address_v2", credentials.addressV2);
        return { ...head, root: await this.tree(rootInvocation, head.authorizer) };
      }
      case "sorobanCredentialsAddressWithDelegates": {
        const head = signed("address_with_delegates", credentials.addressWithDelegates.addressCredentials);
        const delegates = readDelegates(credentials.addressWithDelegates);
        return {
          ...head,
          ...(delegates.length > 0 ? { delegates } : {}),
          root: await this.tree(rootInvocation, head.authorizer),
        };
      }
      case "sorobanCredentialsAddress": {
        // Legacy credentials: a node is described only if the root node is described (SEP 5.2).
        const head = signed("address", credentials.address);
        const root = await this.tree(rootInvocation, head.authorizer);
        const rootDescribed = "described" in root.invocation && root.invocation.described;
        return {
          ...head, addressNotSigned: true,
          root: rootDescribed ? root : await this.tree(rootInvocation, null, "legacy_root_not_described"),
        };
      }
      default:
        return {
          credentials: "unknown", authorizer: null, expirationLedger: null, addressNotSigned: false,
          root: await this.tree(rootInvocation, null, "unsupported_credentials"),
        };
    }
  }
}

function rawLines(args: xdr.ScVal[], names: string[]): Line[] {
  return args.map((arg, i) => ({ label: names[i] ?? `arg ${i}`, value: rawValue(arg) }));
}

function jsonLines(value: xdr.JsonValue): Line[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [{ label: "value", value: typeof value === "string" ? value : JSON.stringify(value) }];
  }
  return Object.entries(value).map(([label, item]) => ({
    label, value: typeof item === "string" ? item : JSON.stringify(item),
  }));
}

function creationLines(args: xdr.CreateContractArgs | xdr.CreateContractArgsV2): Line[] {
  const lines = jsonLines(args.toJson()).filter((l) => l.label !== "constructor_args");
  if (!("constructorArgs" in args)) return lines;
  return [...lines, ...args.constructorArgs.map((arg, i) => ({ label: `constructor arg ${i}`, value: rawValue(arg) }))];
}

function callOf(args: xdr.InvokeContractArgs): Call {
  return {
    contract: String(args.contractAddress.toJson()),
    functionName: args.functionName.toJson(),
    args: args.args,
  };
}

function collectAuthContracts(node: xdr.SorobanAuthorizedInvocation, out: string[]): void {
  if (node.function.type === "sorobanAuthorizedFunctionTypeContractFn") {
    out.push(String(node.function.contractFn.contractAddress.toJson()));
  }
  for (const child of node.subInvocations) collectAuthContracts(child, out);
}

function collectTransactionContracts(operations: xdr.Operation[]): string[] {
  const out: string[] = [];
  for (const op of operations) {
    if (op.body.type !== "invokeHostFunction") continue;
    const { hostFunction, auth } = op.body.invokeHostFunctionOp;
    if (hostFunction.type === "hostFunctionTypeInvokeContract") {
      out.push(String(hostFunction.invokeContract.contractAddress.toJson()));
    }
    for (const entry of auth) collectAuthContracts(entry.rootInvocation, out);
  }
  return out;
}

function decode<T>(text: string, what: string, read: (clean: string) => T): T {
  const clean = text.replace(/\s+/g, "");
  if (clean === "") throw new ReadbackError("empty_input", `There is no ${what} to read.`);
  try {
    return read(clean);
  } catch (cause) {
    // The message does not repeat the input, because the input can be private.
    throw new ReadbackError("bad_xdr", `This text is not a complete ${what} in base64 XDR form. A part can be missing, or this version of Readback is too old for it.`, { cause });
  }
}

/** The text for each reason of a reader in `src/operations/`. */
const UNEXPLAINED_NOTES: Record<OperationReason, string> = {
  unknown_value: "This operation has a value that this version of Readback does not know. Readback does not explain it.",
};

/** Explains each contract call and supported classic operation of a transaction. */
export async function readTransaction(envelopeXdr: string, ctx: ReadContext): Promise<TransactionView> {
  throwIfAborted(ctx.signal);
  const envelope = decode(envelopeXdr, "transaction", (t) => xdr.TransactionEnvelope.fromXdr(t, "base64") as xdr.TransactionEnvelope);
  const conditions = readConditions(envelope);
  let feeSource: string | undefined;
  let source: string;
  let sourceMuxed: xdr.MuxedAccount;
  let account: string;
  let operations: xdr.Operation[];
  let sorobanData: xdr.SorobanTransactionData | null = null;
  if (envelope.type === "envelopeTypeTxV0") {
    const { tx } = envelope.v0;
    sourceMuxed = xdr.MuxedAccount.keyTypeEd25519(tx.sourceAccountEd25519);
    account = underlyingAddress(sourceMuxed);
    source = account;
    operations = tx.operations;
  } else {
    let tx: xdr.Transaction;
    if (envelope.type === "envelopeTypeTxFeeBump") {
      feeSource = String(envelope.feeBump.tx.feeSource.toJson());
      tx = envelope.feeBump.tx.innerTx.v1.tx;
    } else {
      tx = envelope.v1.tx;
    }
    sourceMuxed = tx.sourceAccount;
    source = String(tx.sourceAccount.toJson());
    account = underlyingAddress(tx.sourceAccount);
    operations = tx.operations;
    sorobanData = tx.ext.type === "sorobanData" ? tx.ext.sorobanData : null;
  }

  const reader = new Reader(ctx);
  await reader.prepare(collectTransactionContracts(operations));
  const views: OperationView[] = [];
  for (const [index, op] of operations.entries()) {
    const view: OperationView = {
      index, type: op.body.type, source: op.sourceAccount ? String(op.sourceAccount.toJson()) : null, auth: [],
    };
    const opSourceMuxed = op.sourceAccount ?? sourceMuxed;
    if (op.body.type === "invokeHostFunction") {
      const { hostFunction, auth } = op.body.invokeHostFunctionOp;
      if (hostFunction.type === "hostFunctionTypeInvokeContract") {
        view.invocation = await reader.invocation(callOf(hostFunction.invokeContract), { kind: "host" });
      } else if (hostFunction.type === "hostFunctionTypeUploadContractWasm") {
        view.note = "This operation uploads contract code. Readback does not explain it.";
        view.raw = [
          { label: "wasm_hash", value: wasmHash(hostFunction.wasm) },
          { label: "size_in_bytes", value: String(hostFunction.wasm.length) },
        ];
      } else {
        view.note = "This operation creates a contract. Readback does not explain it.";
        view.raw = creationLines(hostFunction.value);
      }
      const operationAccount = op.sourceAccount ? underlyingAddress(op.sourceAccount) : account;
      for (const entry of auth) view.auth.push(await reader.entry(entry, operationAccount));
    } else {
      const { value } = op.body;
      if (value !== null && value !== undefined) view.raw = jsonLines(value.toJson());
      const explained = explainOperation(op.body, opSourceMuxed, sorobanData);
      if (explained?.explained) view.explanation = explained.operation;
      else if (explained) {
        view.unexplainedReason = explained.reason;
        view.note = UNEXPLAINED_NOTES[explained.reason];
      } else view.note = "This operation is not a contract call. Readback does not explain it.";
    }
    views.push(view);
  }
  return { source, ...(feeSource === undefined ? {} : { feeSource }), conditions, operations: views };
}

/** Explains one authorization entry that a wallet must sign alone (SEP-43 `signAuthEntry`). */
export async function readAuthPreimage(preimageXdr: string, ctx: ReadContext): Promise<AuthEntryView> {
  throwIfAborted(ctx.signal);
  const preimage = decode(preimageXdr, "authorization entry", (t) => xdr.HashIdPreimage.fromXdr(t, "base64") as xdr.HashIdPreimage);
  if (preimage.type !== "envelopeTypeSorobanAuthorization" && preimage.type !== "envelopeTypeSorobanAuthorizationWithAddress") {
    throw new ReadbackError("unsupported_preimage", "This is not an authorization entry of a contract call.");
  }
  const { value } = preimage;
  if (value.networkId.toJson() !== networkId(ctx.networkPassphrase)) {
    throw new ReadbackError("wrong_network", "This authorization entry is for a different network.");
  }
  const reader = new Reader(ctx);
  if (preimage.type === "envelopeTypeSorobanAuthorization") {
    return {
      credentials: "legacy_preimage", authorizer: null, expirationLedger: value.signatureExpirationLedger,
      addressNotSigned: true, root: await reader.tree(value.invocation, null, "legacy_preimage"),
    };
  }
  const ids: string[] = [];
  collectAuthContracts(value.invocation, ids);
  await reader.prepare(ids);
  const authorizer = String(preimage.sorobanAuthorizationWithAddress.address.toJson());
  return {
    credentials: "address_v2", authorizer, expirationLedger: value.signatureExpirationLedger,
    addressNotSigned: false, root: await reader.tree(value.invocation, authorizer),
  };
}

/** Explains one contract call. */
export async function readInvocation(call: Call, ctx: ReadContext): Promise<InvocationView> {
  throwIfAborted(ctx.signal);
  return new Reader(ctx).invocation(call, { kind: "host" });
}
