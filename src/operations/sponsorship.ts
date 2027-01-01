import type * as xdr from "@stellar/stellar-sdk/xdr";
import { readSignerKey, type SignerKeyView } from "../signers.ts";
import { accountRef, type AccountRef, type AssetView, type OperationResult } from "./shared.ts";

export interface BeginSponsoringFutureReservesView {
  kind: "beginSponsoringFutureReserves";
  sponsor: AccountRef;
  sponsored: string;
}

export interface EndSponsoringFutureReservesView {
  kind: "endSponsoringFutureReserves";
  sponsored: AccountRef;
}

export type RevokeSponsorshipTarget =
  | { entry: "account"; account: string }
  | { entry: "trustline"; account: string; asset: AssetView | { kind: "liquidity_pool"; poolId: string } }
  | { entry: "offer"; seller: string; offerId: string }
  | { entry: "data"; account: string; dataName: string }
  | { entry: "claimableBalance"; balanceId: string }
  | { entry: "liquidityPool"; poolId: string }
  | { entry: "signer"; account: string; signerKey: SignerKeyView };

/** Never states who pays after revocation, because the operation alone does not prove it. */
export interface RevokeSponsorshipView {
  kind: "revokeSponsorship";
  account: AccountRef;
  target: RevokeSponsorshipTarget;
}

function readTrustLineAsset(asset: xdr.TrustLineAsset): AssetView | { kind: "liquidity_pool"; poolId: string } {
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
    case "assetTypePoolShare":
      return { kind: "liquidity_pool", poolId: asset.liquidityPoolId.toXdr("hex") };
  }
}

export function readBeginSponsoringFutureReserves(
  op: xdr.BeginSponsoringFutureReservesOp, source: xdr.MuxedAccount,
): OperationResult<BeginSponsoringFutureReservesView> {
  return {
    explained: true,
    operation: {
      kind: "beginSponsoringFutureReserves",
      sponsor: accountRef(source),
      sponsored: String(op.sponsoredId.toJson()),
    },
  };
}

export function readEndSponsoringFutureReserves(
  source: xdr.MuxedAccount,
): OperationResult<EndSponsoringFutureReservesView> {
  return {
    explained: true,
    operation: {
      kind: "endSponsoringFutureReserves",
      sponsored: accountRef(source),
    },
  };
}

export function readRevokeSponsorship(
  op: xdr.RevokeSponsorshipOp, source: xdr.MuxedAccount,
): OperationResult<RevokeSponsorshipView> {
  let target: RevokeSponsorshipTarget | null = null;
  if (op.type === "revokeSponsorshipSigner") {
    target = {
      entry: "signer",
      account: String(op.signer.accountId.toJson()),
      signerKey: readSignerKey(op.signer.signerKey),
    };
  } else if (op.type === "revokeSponsorshipLedgerEntry") {
    const key = op.ledgerKey;
    switch (key.type) {
      case "account":
        target = { entry: "account", account: String(key.account.accountId.toJson()) };
        break;
      case "trustline":
        target = {
          entry: "trustline",
          account: String(key.trustLine.accountId.toJson()),
          asset: readTrustLineAsset(key.trustLine.asset),
        };
        break;
      case "offer":
        target = {
          entry: "offer",
          seller: String(key.offer.sellerId.toJson()),
          offerId: key.offer.offerId.toString(),
        };
        break;
      case "data":
        target = {
          entry: "data",
          account: String(key.data.accountId.toJson()),
          dataName: key.data.dataName.toJson(),
        };
        break;
      case "claimableBalance": {
        const raw = key.claimableBalance.balanceId.toJson();
        target = { entry: "claimableBalance", balanceId: typeof raw === "string" ? raw : JSON.stringify(raw) };
        break;
      }
      case "liquidityPool":
        target = { entry: "liquidityPool", poolId: key.liquidityPool.liquidityPoolId.toXdr("hex") };
        break;
      default:
        target = null;
    }
  }
  if (!target) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: { kind: "revokeSponsorship", account: accountRef(source), target },
  };
}
