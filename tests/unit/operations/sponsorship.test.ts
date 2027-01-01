// Tests sponsorship operations (readback-core issue #21).
import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, context, envelope, type Json } from "../../helpers/build.ts";

const POOL_ID = StrKey.encodeLiquidityPool(Buffer.alloc(32, 0x11));
const CB_ID = StrKey.encodeClaimableBalance(Buffer.concat([Buffer.from([0]), Buffer.alloc(32, 0x22)]));

describe("sponsorship operations (#21)", () => {
  it("explains beginSponsoringFutureReserves and endSponsoringFutureReserves with distinct kinds", async () => {
    const ops: Json[] = [
      { source_account: null, body: { begin_sponsoring_future_reserves: { sponsored_id: BOB } } },
      { source_account: BOB, body: "end_sponsoring_future_reserves" },
    ];
    const view = await readTransaction(envelope(ops, ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "beginSponsoringFutureReserves",
      sponsor: { address: ALICE, account: ALICE },
      sponsored: BOB,
    });
    expect(view.operations[1]?.explanation).toEqual({
      kind: "endSponsoringFutureReserves",
      sponsored: { address: BOB, account: BOB },
    });
  });

  it("explains every entry type of revokeSponsorship without stating who pays afterward", async () => {
    const ops: Json[] = [
      {
        source_account: null,
        body: { revoke_sponsorship: { ledger_entry: { account: { account_id: BOB } } } },
      },
      {
        source_account: null,
        body: {
          revoke_sponsorship: {
            ledger_entry: {
              trustline: {
                account_id: BOB,
                asset: { credit_alphanum4: { asset_code: "USDC", issuer: ALICE } },
              },
            },
          },
        },
      },
      {
        source_account: null,
        body: { revoke_sponsorship: { ledger_entry: { offer: { seller_id: BOB, offer_id: "77" } } } },
      },
      {
        source_account: null,
        body: { revoke_sponsorship: { ledger_entry: { data: { account_id: BOB, data_name: "k" } } } },
      },
      {
        source_account: null,
        body: {
          revoke_sponsorship: {
            ledger_entry: { claimable_balance: { balance_id: CB_ID } },
          },
        },
      },
      {
        source_account: null,
        body: { revoke_sponsorship: { ledger_entry: { liquidity_pool: { liquidity_pool_id: POOL_ID } } } },
      },
      {
        source_account: null,
        body: { revoke_sponsorship: { signer: { account_id: BOB, signer_key: ALICE } } },
      },
    ];

    const view = await readTransaction(envelope(ops, ALICE), context());
    const entries = view.operations.map((op) =>
      op.explanation?.kind === "revokeSponsorship" ? op.explanation.target.entry : null,
    );
    expect(entries).toEqual(["account", "trustline", "offer", "data", "claimableBalance", "liquidityPool", "signer"]);
  });
});
