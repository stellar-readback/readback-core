import * as xdr from "@stellar/stellar-sdk/xdr";
import { formatAmount } from "../formats.ts";
import { SAC_DECIMALS } from "../sac.ts";

/** An account in a classic operation. */
export interface AccountRef {
  /** The address in the transaction: G, or M for a muxed account. Always show this one. */
  address: string;
  /** The G address below it. It is the same as `address` when the account is not muxed. Compare accounts with this one. */
  account: string;
}

/** A classic asset. The code alone is not sufficient, because any account can use the same code. */
export type AssetView = { kind: "native" } | { kind: "issued"; code: string; issuer: string };

/** An amount of a classic asset, in exact stroop strings alongside a formatted 7-decimal string. */
export interface ClassicAmount {
  units: string;
  formatted: string;
  asset: AssetView;
}

/** Why an operation is not explained. The raw contents are then the only result, as for a contract call. */
export type OperationReason =
  /** A flag, a type or a number that this version does not know. */
  | "unknown_value";

/** The answer of each reader in this folder. */
export type OperationResult<T> = { explained: true; operation: T } | { explained: false; reason: OperationReason };

/** Underlying G address of a muxed or plain Ed25519 account. */
export function underlyingAddress(account: xdr.MuxedAccount): string {
  const key = account.type === "keyTypeEd25519" ? account.ed25519 : account.med25519.ed25519;
  return String(xdr.PublicKey.publicKeyTypeEd25519(key).toJson());
}

/** Builds an AccountRef preserving both the muxed address (if any) and its underlying G account. */
export function accountRef(muxed: xdr.MuxedAccount): AccountRef {
  return { address: String(muxed.toJson()), account: underlyingAddress(muxed) };
}

/** Converts an XDR Asset to AssetView. */
export function assetView(asset: xdr.Asset): AssetView {
  switch (asset.type) {
    case "assetTypeNative":
      return { kind: "native" };
    case "assetTypeCreditAlphanum4":
      return {
        kind: "issued",
        code: String(asset.alphaNum4.assetCode.toJson()),
        issuer: String(asset.alphaNum4.issuer.toJson()),
      };
    case "assetTypeCreditAlphanum12":
      return {
        kind: "issued",
        code: String(asset.alphaNum12.assetCode.toJson()),
        issuer: String(asset.alphaNum12.issuer.toJson()),
      };
  }
}

/** Formats a 7-decimal classic amount from an exact bigint stroop count. */
export function classicAmount(units: bigint, asset: AssetView): ClassicAmount {
  return {
    units: units.toString(),
    formatted: formatAmount(units, SAC_DECIMALS),
    asset,
  };
}
