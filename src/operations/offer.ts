import type * as xdr from "@stellar/stellar-sdk/xdr";
import {
  accountRef, type AccountRef, assetView, type AssetView, classicAmount, type ClassicAmount, type OperationResult,
} from "./shared.ts";

/** The price of one unit of an asset, counted in the other asset. */
export interface OfferPrice {
  /** The exact price is `n / d`. */
  n: number;
  d: number;
  /** `n / d` as a decimal number. */
  formatted: string;
  /** False if `formatted` has fewer digits than the exact price. An application then says "about". */
  exact: boolean;
}

interface OfferBase {
  account: AccountRef;
  /** The asset that the account gives. */
  selling: AssetView;
  /** The asset that the account gets. */
  buying: AssetView;
}

/** What the operation does with the offer. The ledger uses ID 0 for a new offer, and amount 0 to remove one. */
type OfferChange =
  | { action: "create"; offerId: null; amount: ClassicAmount; price: OfferPrice }
  | { action: "update"; offerId: string; amount: ClassicAmount; price: OfferPrice }
  | { action: "delete"; offerId: string; amount: null; price: null };

/** `amount` is in the asset that the account gives. `price` is for one unit of it, in the asset that the account gets. */
export type ManageSellOfferView = OfferBase & { kind: "manageSellOffer" } & OfferChange;

/** `amount` is in the asset that the account gets. `price` is for one unit of it, in the asset that the account gives. */
export type ManageBuyOfferView = OfferBase & { kind: "manageBuyOffer" } & OfferChange;

/** As a sell offer, but it does not take another offer that has the same price. It is always a new offer. */
export type CreatePassiveSellOfferView = OfferBase & { kind: "createPassiveSellOffer" } & Extract<OfferChange, { action: "create" }>;

/** `n` and `d` are 32-bit integers, so 17 decimals always keep 7 digits or more. */
const PRICE_DECIMALS = 17;
const PRICE_DIGITS = 7;

/** The decimal form of a price: the full whole part, and 7 digits that are not leading zeros. Null if it is not possible. */
export function offerPrice(price: { n: number; d: number }): OfferPrice | null {
  const { n, d } = price;
  if (n <= 0 || d <= 0) return null;
  const top = BigInt(n) * 10n ** BigInt(PRICE_DECIMALS);
  const digits = (top / BigInt(d)).toString().padStart(PRICE_DECIMALS + 1, "0");
  const whole = digits.slice(0, -PRICE_DECIMALS);
  const fraction = digits.slice(-PRICE_DECIMALS);
  const leadingZeros = whole === "0" ? fraction.length - fraction.replace(/^0+/, "").length : 0;
  const keep = whole === "0" ? leadingZeros + PRICE_DIGITS : Math.max(0, PRICE_DIGITS - whole.length);
  const shown = fraction.slice(0, keep).replace(/0+$/, "");
  const exact = top % BigInt(d) === 0n && /^0*$/.test(fraction.slice(keep));
  return { n, d, formatted: shown === "" ? whole : `${whole}.${shown}`, exact };
}

function readChange(units: bigint, asset: AssetView, rawPrice: xdr.Price, offerId: bigint): OfferChange | null {
  const price = offerPrice(rawPrice);
  if (units < 0n || offerId < 0n || !price) return null;
  if (units === 0n) return offerId === 0n ? null : { action: "delete", offerId: offerId.toString(), amount: null, price: null };
  const amount = classicAmount(units, asset);
  return offerId === 0n
    ? { action: "create", offerId: null, amount, price }
    : { action: "update", offerId: offerId.toString(), amount, price };
}

/** Explains `manageSellOffer`. It fails closed for a value that the ledger cannot accept. */
export function readManageSellOffer(op: xdr.ManageSellOfferOp, source: xdr.MuxedAccount): OperationResult<ManageSellOfferView> {
  const selling = assetView(op.selling);
  const change = readChange(op.amount, selling, op.price, op.offerId);
  if (!change) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: { kind: "manageSellOffer", account: accountRef(source), selling, buying: assetView(op.buying), ...change },
  };
}

/** Explains `manageBuyOffer`. It fails closed for a value that the ledger cannot accept. */
export function readManageBuyOffer(op: xdr.ManageBuyOfferOp, source: xdr.MuxedAccount): OperationResult<ManageBuyOfferView> {
  const buying = assetView(op.buying);
  const change = readChange(op.buyAmount, buying, op.price, op.offerId);
  if (!change) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: { kind: "manageBuyOffer", account: accountRef(source), selling: assetView(op.selling), buying, ...change },
  };
}

/** Explains `createPassiveSellOffer`. The XDR has no offer ID, because the offer is always new. */
export function readCreatePassiveSellOffer(
  op: xdr.CreatePassiveSellOfferOp, source: xdr.MuxedAccount,
): OperationResult<CreatePassiveSellOfferView> {
  const selling = assetView(op.selling);
  const change = readChange(op.amount, selling, op.price, 0n);
  if (change?.action !== "create") return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: { kind: "createPassiveSellOffer", account: accountRef(source), selling, buying: assetView(op.buying), ...change },
  };
}
