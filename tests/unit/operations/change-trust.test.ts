// PRD R15 (CORE-16): changeTrust operation explanation
import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json, sha256, USDC_ISSUER } from "../../helpers/build.ts";

const USDC_ASSET: Json = { credit_alphanum4: { asset_code: "USDC", issuer: USDC_ISSUER } };
const MAX_I64 = "9223372036854775807";

function changeTrustOp(line: Json, limit: string, sourceAccount: string | null = null): Json {
  return { source_account: sourceAccount, body: { change_trust: { line, limit } } };
}

describe("changeTrust (CORE-16)", () => {
  it("gives the asset, the issuer and the limit", async () => {
    const view = await readTransaction(envelope([changeTrustOp(USDC_ASSET, "500000000")], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "changeTrust",
      account: { address: ALICE, account: ALICE },
      line: { kind: "asset", asset: { kind: "issued", code: "USDC", issuer: USDC_ISSUER } },
      limit: { kind: "units", units: "500000000", formatted: "50" },
    });
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
    expect(() => JSON.stringify(view)).not.toThrow();
  });

  it("a limit of 0 is a removal", async () => {
    const view = await readTransaction(envelope([changeTrustOp(USDC_ASSET, "0")], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "changeTrust",
      limit: { kind: "remove" },
    });
  });

  it("the largest limit (i64 max) is marked as maximum, not a normal number", async () => {
    const view = await readTransaction(envelope([changeTrustOp(USDC_ASSET, MAX_I64)], ALICE), context());
    expect(view.operations[0]?.explanation).toMatchObject({
      kind: "changeTrust",
      limit: { kind: "maximum" },
    });
  });

  it("a pool share gives the two assets, the fee basis points and the computed poolId", async () => {
    const params: Json = {
      liquidity_pool_constant_product: { asset_a: "native", asset_b: USDC_ASSET, fee: 30 },
    };
    const expectedPoolId = sha256(xdr.LiquidityPoolParameters.fromJson(params).toXdr());
    const view = await readTransaction(envelope([changeTrustOp({ pool_share: params }, MAX_I64)], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "changeTrust",
      account: { address: ALICE, account: ALICE },
      line: {
        kind: "pool_share",
        assets: [{ kind: "native" }, { kind: "issued", code: "USDC", issuer: USDC_ISSUER }],
        feeBasisPoints: 30,
        poolId: expectedPoolId,
      },
      limit: { kind: "maximum" },
    });
  });

  it("native gives the raw contents with no explanation", async () => {
    const view = await readTransaction(envelope([changeTrustOp("native", MAX_I64)], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
    expect(view.operations[0]?.note).toContain("does not know");
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("a negative limit gives the raw contents with no explanation", async () => {
    const view = await readTransaction(envelope([changeTrustOp(USDC_ASSET, "-1")], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.unexplainedReason).toBe("unknown_value");
    expect(view.operations[0]?.note).toContain("does not know");
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
  });
});
