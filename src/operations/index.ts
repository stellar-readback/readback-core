import type * as xdr from "@stellar/stellar-sdk/xdr";
import { type AccountMergeView, readAccountMerge } from "./account-merge.ts";
import { type BumpSequenceView, readBumpSequence } from "./bump-sequence.ts";
import { type ChangeTrustView, readChangeTrust } from "./change-trust.ts";
import {
  type ClaimClaimableBalanceView, type CreateClaimableBalanceView,
  readClaimClaimableBalance, readCreateClaimableBalance,
} from "./claimable-balance.ts";
import { type CreateAccountView, readCreateAccount } from "./create-account.ts";
import {
  type ExtendFootprintTtlView, type RestoreFootprintView,
  readExtendFootprintTtl, readRestoreFootprint,
} from "./footprint.ts";
import {
  type LiquidityPoolDepositView, type LiquidityPoolWithdrawView,
  readLiquidityPoolDeposit, readLiquidityPoolWithdraw,
} from "./liquidity-pool.ts";
import { type ManageDataView, readManageData } from "./manage-data.ts";
import {
  type CreatePassiveSellOfferView, type ManageBuyOfferView, type ManageSellOfferView,
  readCreatePassiveSellOffer, readManageBuyOffer, readManageSellOffer,
} from "./offer.ts";
import {
  type PathPaymentStrictReceiveView, type PathPaymentStrictSendView, readPathPaymentStrictReceive, readPathPaymentStrictSend,
} from "./path-payment.ts";
import { type PaymentView, readPayment } from "./payment.ts";
import { readSetOptions, type SetOptionsView } from "./set-options.ts";
import type { OperationResult } from "./shared.ts";
import {
  type BeginSponsoringFutureReservesView, type EndSponsoringFutureReservesView, type RevokeSponsorshipView,
  readBeginSponsoringFutureReserves, readEndSponsoringFutureReserves, readRevokeSponsorship,
} from "./sponsorship.ts";
import {
  type ClawbackView, type SetTrustLineFlagsView,
  readClawback, readSetTrustLineFlags,
} from "./trustline-flags-clawback.ts";
import type { Satisfies } from "../type-checks.ts";

export type { AccountMergeView } from "./account-merge.ts";
export type { BumpSequenceView } from "./bump-sequence.ts";
export type { ChangeTrustView, TrustLimit, TrustLineView } from "./change-trust.ts";
export type {
  ClaimantView, ClaimClaimableBalanceView, ClaimPredicateView, CreateClaimableBalanceView,
} from "./claimable-balance.ts";
export type { CreateAccountView } from "./create-account.ts";
export type { ExtendFootprintTtlView, RestoreFootprintView } from "./footprint.ts";
export type { LiquidityPoolDepositView, LiquidityPoolWithdrawView, PoolAssetAmount } from "./liquidity-pool.ts";
export type { ManageDataView } from "./manage-data.ts";
export type { CreatePassiveSellOfferView, ManageBuyOfferView, ManageSellOfferView, OfferPrice } from "./offer.ts";
export type { PathPaymentStrictReceiveView, PathPaymentStrictSendView } from "./path-payment.ts";
export type { PaymentView } from "./payment.ts";
export type { AccountChange, AccountFlag, AccountFlagBits, SetOptionsView } from "./set-options.ts";
export type { AccountRef, AssetView, ClassicAmount, OperationReason, OperationResult } from "./shared.ts";
export type {
  BeginSponsoringFutureReservesView, EndSponsoringFutureReservesView, RevokeSponsorshipTarget, RevokeSponsorshipView,
} from "./sponsorship.ts";
export type { ClawbackView, SetTrustLineFlagsView, TrustLineFlag } from "./trustline-flags-clawback.ts";

/** `kind` is the same text as `OperationView.type`. */
export type ExplainedOperation =
  | PaymentView | PathPaymentStrictSendView | PathPaymentStrictReceiveView
  | ManageSellOfferView | ManageBuyOfferView | CreatePassiveSellOfferView
  | CreateAccountView | ChangeTrustView | SetOptionsView | AccountMergeView
  | ManageDataView | CreateClaimableBalanceView | ClaimClaimableBalanceView
  | SetTrustLineFlagsView | ClawbackView
  | BeginSponsoringFutureReservesView | EndSponsoringFutureReservesView | RevokeSponsorshipView
  | LiquidityPoolDepositView | LiquidityPoolWithdrawView
  | ExtendFootprintTtlView | RestoreFootprintView | BumpSequenceView;

/** The type check fails if a `kind` is not a name of an operation in the XDR. */
export type ExplainedOperationName = Satisfies<xdr.OperationBodyVariantName, ExplainedOperation["kind"]>;

/**
 * Explains a supported classic operation, or returns null when this version has no reader for the operation type.
 * `source` is the operation source if set, otherwise the transaction source.
 */
export function explainOperation(
  body: xdr.OperationBody, source: xdr.MuxedAccount, sorobanData: xdr.SorobanTransactionData | null = null,
): OperationResult<ExplainedOperation> | null {
  switch (body.type) {
    case "payment":
      return readPayment(body.paymentOp, source);
    case "pathPaymentStrictSend":
      return readPathPaymentStrictSend(body.pathPaymentStrictSendOp, source);
    case "pathPaymentStrictReceive":
      return readPathPaymentStrictReceive(body.pathPaymentStrictReceiveOp, source);
    case "manageSellOffer":
      return readManageSellOffer(body.manageSellOfferOp, source);
    case "manageBuyOffer":
      return readManageBuyOffer(body.manageBuyOfferOp, source);
    case "createPassiveSellOffer":
      return readCreatePassiveSellOffer(body.createPassiveSellOfferOp, source);
    case "createAccount":
      return readCreateAccount(body.createAccountOp, source);
    case "changeTrust":
      return readChangeTrust(body.changeTrustOp, source);
    case "setOptions":
      return readSetOptions(body.setOptionsOp, source);
    case "accountMerge":
      return readAccountMerge(body.destination, source);
    case "manageData":
      return readManageData(body.manageDataOp, source);
    case "createClaimableBalance":
      return readCreateClaimableBalance(body.createClaimableBalanceOp, source);
    case "claimClaimableBalance":
      return readClaimClaimableBalance(body.claimClaimableBalanceOp, source);
    case "setTrustLineFlags":
      return readSetTrustLineFlags(body.setTrustLineFlagsOp, source);
    case "clawback":
      return readClawback(body.clawbackOp, source);
    case "beginSponsoringFutureReserves":
      return readBeginSponsoringFutureReserves(body.beginSponsoringFutureReservesOp, source);
    case "endSponsoringFutureReserves":
      return readEndSponsoringFutureReserves(source);
    case "revokeSponsorship":
      return readRevokeSponsorship(body.revokeSponsorshipOp, source);
    case "liquidityPoolDeposit":
      return readLiquidityPoolDeposit(body.liquidityPoolDepositOp, source);
    case "liquidityPoolWithdraw":
      return readLiquidityPoolWithdraw(body.liquidityPoolWithdrawOp, source);
    case "extendFootprintTtl":
      return readExtendFootprintTtl(body.extendFootprintTtlOp, source, sorobanData);
    case "restoreFootprint":
      return readRestoreFootprint(source, sorobanData);
    case "bumpSequence":
      return readBumpSequence(body.bumpSequenceOp, source);
    default:
      return null;
  }
}
