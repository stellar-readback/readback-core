import * as xdr from "@stellar/stellar-sdk/xdr";
import { formatAmount } from "./formats.ts";
import { SAC_DECIMALS } from "./sac.ts";
import { readSignerKey, type SignerKeyView } from "./signers.ts";
import type { Satisfies } from "./type-checks.ts";

/** All fees are exact decimal strings in stroops (0.0000001 XLM) alongside formatted XLM strings. */
export interface FeeView {
  /** The most that the network can take, in stroops. For a fee-bump transaction, this is the outer fee. */
  maximum: string;
  /** Formatted maximum fee in XLM. */
  maximumXlm: string;
  /** The account that pays: the fee source of a fee-bump transaction, or the source of the transaction. */
  payer: string;
  /** Only for a fee-bump transaction: the fee in the inner transaction, in stroops. */
  inner?: string;
  /** Only for a fee-bump transaction: formatted inner fee in XLM. */
  innerXlm?: string;
}

export type MemoView =
  | { kind: "none" }
  /** 28 bytes or less, untrusted. Control characters and invalid UTF-8 bytes are escaped via SEP-51. */
  | { kind: "text"; text: string }
  /** Unsigned 64-bit integer as an exact decimal string. */
  | { kind: "id"; id: string }
  /** 32 bytes as lowercase hex text. */
  | { kind: "hash" | "return"; hash: string };

/** The view for each type in the XDR. The type check fails if the SDK gets a new type of memo. */
export type MemoKinds = Satisfies<Record<xdr.MemoVariantName, MemoView["kind"]>, {
  memoNone: "none";
  memoText: "text";
  memoId: "id";
  memoHash: "hash";
  memoReturn: "return";
}>;

/** Seconds since 1970 as exact decimal strings. In the XDR, 0 means "no limit": the view has null. */
export interface TimeLimits {
  notBefore: string | null;
  notAfter: string | null;
}

/** In the XDR, 0 means "no limit": the view has null. */
export interface LedgerLimits {
  /** The first ledger in which the transaction can run. */
  first: number | null;
  /** The transaction cannot run in this ledger or a later one. `maxLedger` in the XDR is not included. */
  before: number | null;
}

export interface SequenceRules {
  /** The sequence number of the transaction, as an exact decimal string. */
  number: string;
  /** Minimum account sequence number, or null if it must be exactly `number - 1`. */
  minimum: string | null;
  /** Seconds since the account sequence number changed, as an exact decimal string. "0" means no rule. */
  minimumAge: string;
  /** Ledgers since the account sequence number changed. 0 means no rule. */
  minimumLedgerGap: number;
}

export interface TransactionConditions {
  fee: FeeView;
  memo: MemoView;
  time: TimeLimits;
  ledgers: LedgerLimits;
  sequence: SequenceRules;
  /** Keys that must also approve. The network permits two or less. */
  extraSigners: SignerKeyView[];
}

function readMemo(memo: xdr.Memo): MemoView {
  switch (memo.type) {
    case "memoNone":
      return { kind: "none" };
    case "memoText":
      return { kind: "text", text: memo.text.toJson() };
    case "memoId":
      return { kind: "id", id: memo.id.toString() };
    case "memoHash":
      return { kind: "hash", hash: String(memo.hash.toJson()) };
    case "memoReturn":
      return { kind: "return", hash: String(memo.retHash.toJson()) };
  }
}

function readTimeBounds(bounds: xdr.TimeBounds | null): TimeLimits {
  if (!bounds) return { notBefore: null, notAfter: null };
  return {
    notBefore: bounds.minTime === 0n ? null : bounds.minTime.toString(),
    notAfter: bounds.maxTime === 0n ? null : bounds.maxTime.toString(),
  };
}

function readLedgerBounds(bounds: xdr.LedgerBounds | null): LedgerLimits {
  if (!bounds) return { first: null, before: null };
  return {
    first: bounds.minLedger === 0 ? null : bounds.minLedger,
    before: bounds.maxLedger === 0 ? null : bounds.maxLedger,
  };
}

/** Reads the fee, memo, time/ledger/sequence preconditions and extra signers of a transaction envelope. */
export function readConditions(envelope: xdr.TransactionEnvelope): TransactionConditions {
  if (envelope.type === "envelopeTypeTxV0") {
    const { tx } = envelope.v0;
    const payer = String(xdr.PublicKey.publicKeyTypeEd25519(tx.sourceAccountEd25519).toJson());
    const maxFee = BigInt(tx.fee);
    return {
      fee: { maximum: maxFee.toString(), maximumXlm: formatAmount(maxFee, SAC_DECIMALS), payer },
      memo: readMemo(tx.memo),
      time: readTimeBounds(tx.timeBounds),
      ledgers: { first: null, before: null },
      sequence: { number: tx.seqNum.toString(), minimum: null, minimumAge: "0", minimumLedgerGap: 0 },
      extraSigners: [],
    };
  }

  let fee: FeeView;
  let tx: xdr.Transaction;
  if (envelope.type === "envelopeTypeTxFeeBump") {
    const outer = envelope.feeBump.tx;
    tx = outer.innerTx.v1.tx;
    const maxFee = BigInt(outer.fee);
    const innerFee = BigInt(tx.fee);
    fee = {
      maximum: maxFee.toString(),
      maximumXlm: formatAmount(maxFee, SAC_DECIMALS),
      payer: String(outer.feeSource.toJson()),
      inner: innerFee.toString(),
      innerXlm: formatAmount(innerFee, SAC_DECIMALS),
    };
  } else {
    tx = envelope.v1.tx;
    const maxFee = BigInt(tx.fee);
    fee = {
      maximum: maxFee.toString(),
      maximumXlm: formatAmount(maxFee, SAC_DECIMALS),
      payer: String(tx.sourceAccount.toJson()),
    };
  }

  let time: TimeLimits = { notBefore: null, notAfter: null };
  let ledgers: LedgerLimits = { first: null, before: null };
  let sequence: SequenceRules = { number: tx.seqNum.toString(), minimum: null, minimumAge: "0", minimumLedgerGap: 0 };
  let extraSigners: SignerKeyView[] = [];

  if (tx.cond.type === "precondTime") {
    time = readTimeBounds(tx.cond.timeBounds);
  } else if (tx.cond.type === "precondV2") {
    const { v2 } = tx.cond;
    time = readTimeBounds(v2.timeBounds);
    ledgers = readLedgerBounds(v2.ledgerBounds);
    sequence = {
      number: tx.seqNum.toString(),
      minimum: v2.minSeqNum === null ? null : v2.minSeqNum.toString(),
      minimumAge: v2.minSeqAge.toString(),
      minimumLedgerGap: v2.minSeqLedgerGap,
    };
    extraSigners = v2.extraSigners.map(readSignerKey);
  }

  return { fee, memo: readMemo(tx.memo), time, ledgers, sequence, extraSigners };
}
