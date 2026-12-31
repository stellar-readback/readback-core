import type * as xdr from "@stellar/stellar-sdk/xdr";
import {
  accountRef, type AccountRef, assetView, type AssetView, classicAmount, type ClassicAmount, type OperationResult,
} from "./shared.ts";

interface PathPaymentAccounts {
  from: AccountRef;
  /** It can be the same account as `from`. The operation is then only an exchange. */
  to: AccountRef;
  /** The assets between the two amounts, in the order of the XDR. It can be empty. */
  path: AssetView[];
}

/** Sends an exact amount. The receiver gets the other asset. */
export interface PathPaymentStrictSendView extends PathPaymentAccounts {
  kind: "pathPaymentStrictSend";
  send: ClassicAmount;
  /** The operation fails if the receiver would get less. */
  receiveMin: ClassicAmount;
}

/** The receiver gets an exact amount. The sender pays with the other asset. */
export interface PathPaymentStrictReceiveView extends PathPaymentAccounts {
  kind: "pathPaymentStrictReceive";
  /** The operation fails if the sender would pay more. */
  sendMax: ClassicAmount;
  receive: ClassicAmount;
}

/** Explains `pathPaymentStrictSend`. An amount of 0 or less is not possible, so it is not explained. */
export function readPathPaymentStrictSend(
  op: xdr.PathPaymentStrictSendOp, source: xdr.MuxedAccount,
): OperationResult<PathPaymentStrictSendView> {
  if (op.sendAmount <= 0n || op.destMin <= 0n) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "pathPaymentStrictSend",
      from: accountRef(source),
      to: accountRef(op.destination),
      send: classicAmount(op.sendAmount, assetView(op.sendAsset)),
      receiveMin: classicAmount(op.destMin, assetView(op.destAsset)),
      path: op.path.map(assetView),
    },
  };
}

/** Explains `pathPaymentStrictReceive`. An amount of 0 or less is not possible, so it is not explained. */
export function readPathPaymentStrictReceive(
  op: xdr.PathPaymentStrictReceiveOp, source: xdr.MuxedAccount,
): OperationResult<PathPaymentStrictReceiveView> {
  if (op.sendMax <= 0n || op.destAmount <= 0n) return { explained: false, reason: "unknown_value" };
  return {
    explained: true,
    operation: {
      kind: "pathPaymentStrictReceive",
      from: accountRef(source),
      to: accountRef(op.destination),
      sendMax: classicAmount(op.sendMax, assetView(op.sendAsset)),
      receive: classicAmount(op.destAmount, assetView(op.destAsset)),
      path: op.path.map(assetView),
    },
  };
}
