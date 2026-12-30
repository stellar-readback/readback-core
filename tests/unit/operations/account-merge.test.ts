// PRD R15 (CORE-16): accountMerge operation explanation
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, CAROL, context, envelope, type Json, muxedAccount } from "../../helpers/build.ts";

function accountMergeOp(destination: string, sourceAccount: string | null = null): Json {
  return { source_account: sourceAccount, body: { account_merge: destination } };
}

describe("accountMerge (CORE-16)", () => {
  it("gives the account that closes and the account that receives the XLM", async () => {
    const view = await readTransaction(envelope([accountMergeOp(BOB)], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "accountMerge",
      closes: { address: ALICE, account: ALICE },
      receives: { address: BOB, account: BOB },
    });
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("a muxed receiver gives the M address and the G address", async () => {
    const muxed = muxedAccount(2, 77n);
    const view = await readTransaction(envelope([accountMergeOp(muxed)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "accountMerge",
      receives: { address: muxed, account: BOB },
    });
  });

  it("a different operation source is the account that closes", async () => {
    const view = await readTransaction(envelope([accountMergeOp(BOB, CAROL)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "accountMerge",
      closes: { address: CAROL, account: CAROL },
      receives: { address: BOB, account: BOB },
    });
  });

  it("gives no amount", async () => {
    const view = await readTransaction(envelope([accountMergeOp(BOB)], ALICE), context());
    const explanation = view.operations[0]?.explanation;
    expect(explanation?.kind).toBe("accountMerge");
    expect("amount" in (explanation ?? {})).toBe(false);
  });
});
