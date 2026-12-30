// PRD R14 (CORE-15): createAccount operation explanation
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, CAROL, context, envelope, type Json } from "../../helpers/build.ts";

function createAccountOp(destination: string, startingBalance: string, sourceAccount: string | null = null): Json {
  return {
    source_account: sourceAccount,
    body: { create_account: { destination, starting_balance: startingBalance } },
  };
}

describe("createAccount (CORE-15)", () => {
  it("gives who pays, the new account and the first balance", async () => {
    const view = await readTransaction(envelope([createAccountOp(BOB, "15000000")], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "createAccount",
      from: { address: ALICE, account: ALICE },
      newAccount: BOB,
      startingBalance: { units: "15000000", formatted: "1.5", asset: { kind: "native" } },
    });
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("a different operation source is the account that pays", async () => {
    const view = await readTransaction(envelope([createAccountOp(BOB, "10000000", CAROL)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "createAccount",
      from: { address: CAROL, account: CAROL },
      newAccount: BOB,
    });
  });

  it("a first balance of 0 is explained", async () => {
    const view = await readTransaction(envelope([createAccountOp(BOB, "0")], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "createAccount",
      startingBalance: { units: "0", formatted: "0", asset: { kind: "native" } },
    });
  });

  it("the raw contents are still there", async () => {
    const view = await readTransaction(envelope([createAccountOp(BOB, "15000000")], ALICE), context());
    const op = view.operations[0];
    expect(op?.explanation?.kind).toBe("createAccount");
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
    expect(JSON.stringify(op?.raw)).toContain(BOB);
    expect(JSON.stringify(op?.raw)).toContain("15000000");
  });
});
