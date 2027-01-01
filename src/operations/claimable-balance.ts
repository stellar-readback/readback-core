import type * as xdr from "@stellar/stellar-sdk/xdr";
import { formatDuration, formatTimestamp } from "../formats.ts";
import { accountRef, type AccountRef, assetView, classicAmount, type ClassicAmount, type OperationResult } from "./shared.ts";

export type ClaimPredicateView =
  | { kind: "unconditional" }
  | { kind: "before_absolute_time"; timestamp: string; formatted: string }
  | { kind: "before_relative_time"; seconds: string; formatted: string }
  | { kind: "and"; predicates: ClaimPredicateView[] }
  | { kind: "or"; predicates: ClaimPredicateView[] }
  | { kind: "not"; predicate: ClaimPredicateView };

export interface ClaimantView {
  destination: string;
  predicate: ClaimPredicateView;
}

export interface CreateClaimableBalanceView {
  kind: "createClaimableBalance";
  account: AccountRef;
  amount: ClassicAmount;
  claimants: ClaimantView[];
}

export interface ClaimClaimableBalanceView {
  kind: "claimClaimableBalance";
  account: AccountRef;
  balanceId: string;
  /** The transaction does not contain the balance amount or asset. */
  amountKnown: false;
}

const MAX_PREDICATE_DEPTH = 16;

function readPredicate(predicate: xdr.ClaimPredicate, depth: number): ClaimPredicateView | null {
  if (depth > MAX_PREDICATE_DEPTH) return null;
  switch (predicate.type) {
    case "claimPredicateUnconditional":
      return { kind: "unconditional" };
    case "claimPredicateBeforeAbsoluteTime": {
      const formatted = formatTimestamp(predicate.absBefore);
      if (formatted === null) return null;
      return { kind: "before_absolute_time", timestamp: predicate.absBefore.toString(), formatted };
    }
    case "claimPredicateBeforeRelativeTime": {
      if (predicate.relBefore < 0n) return null;
      return {
        kind: "before_relative_time",
        seconds: predicate.relBefore.toString(),
        formatted: formatDuration(predicate.relBefore),
      };
    }
    case "claimPredicateAnd": {
      if (predicate.andPredicates.length !== 2) return null;
      const children: ClaimPredicateView[] = [];
      for (const child of predicate.andPredicates) {
        const read = readPredicate(child, depth + 1);
        if (!read) return null;
        children.push(read);
      }
      return { kind: "and", predicates: children };
    }
    case "claimPredicateOr": {
      if (predicate.orPredicates.length !== 2) return null;
      const children: ClaimPredicateView[] = [];
      for (const child of predicate.orPredicates) {
        const read = readPredicate(child, depth + 1);
        if (!read) return null;
        children.push(read);
      }
      return { kind: "or", predicates: children };
    }
    case "claimPredicateNot": {
      if (predicate.notPredicate === null) return null;
      const inner = readPredicate(predicate.notPredicate, depth + 1);
      if (!inner) return null;
      return { kind: "not", predicate: inner };
    }
    default:
      return null;
  }
}

/** Explains `createClaimableBalance`. Fails closed on invalid amounts, unknown claimant types, or overly deep predicates. */
export function readCreateClaimableBalance(
  op: xdr.CreateClaimableBalanceOp, source: xdr.MuxedAccount,
): OperationResult<CreateClaimableBalanceView> {
  if (op.amount <= 0n || op.claimants.length === 0) return { explained: false, reason: "unknown_value" };
  const claimants: ClaimantView[] = [];
  for (const claimant of op.claimants) {
    if (claimant.type !== "claimantTypeV0") return { explained: false, reason: "unknown_value" };
    const predicate = readPredicate(claimant.v0.predicate, 0);
    if (!predicate) return { explained: false, reason: "unknown_value" };
    claimants.push({ destination: String(claimant.v0.destination.toJson()), predicate });
  }
  return {
    explained: true,
    operation: {
      kind: "createClaimableBalance",
      account: accountRef(source),
      amount: classicAmount(op.amount, assetView(op.asset)),
      claimants,
    },
  };
}

/** Explains `claimClaimableBalance`. The transaction does not include the claimed amount or asset. */
export function readClaimClaimableBalance(
  op: xdr.ClaimClaimableBalanceOp, source: xdr.MuxedAccount,
): OperationResult<ClaimClaimableBalanceView> {
  const raw = op.balanceId.toJson();
  const balanceId = typeof raw === "string" ? raw : JSON.stringify(raw);
  return {
    explained: true,
    operation: {
      kind: "claimClaimableBalance",
      account: accountRef(source),
      balanceId,
      amountKnown: false,
    },
  };
}
