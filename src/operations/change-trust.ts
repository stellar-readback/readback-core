// Scaffold for CORE-16. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the explanation of `changeTrust`. This is the classic operation, not `trust` of a Stellar asset contract.
// XDR: `ChangeTrustOp` has `line` (an asset or a pool share) and `limit`.

import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { AccountRef, AssetView, OperationResult } from "./shared.ts";

/** What the account agrees to hold. */
export type TrustLineView =
  /** Native is not a correct value here, but the XDR permits it. Do not explain such an operation. */
  | { kind: "asset"; asset: Extract<AssetView, { kind: "issued" }> }
  | {
      kind: "pool_share";
      assets: [AssetView, AssetView];
      /** In 0.01 percent. The network permits only 30 now. */
      feeBasisPoints: number;
      /**
       * Open question: the XDR has the parameters and not the pool ID. The ID is the SHA-256 of the
       * `LiquidityPoolParameters`. Is it useful for a person?
       */
      poolId?: string;
    };

/** The limit in the XDR is a signed 64-bit integer. */
export type TrustLimit =
  /** 0 removes the trustline. */
  | { kind: "remove" }
  /** 9223372036854775807, the largest value. Wallets use it for "no limit". */
  | { kind: "maximum" }
  /** In units of 0.0000001. A negative value is not correct: do not explain such an operation. */
  | { kind: "units"; units: bigint };

export interface ChangeTrustView {
  kind: "changeTrust";
  account: AccountRef;
  line: TrustLineView;
  limit: TrustLimit;
}

/** Planned function. `source` is the account that holds the trustline. */
export type ReadChangeTrust = (op: xdr.ChangeTrustOp, source: xdr.MuxedAccount) => OperationResult<ChangeTrustView>;
