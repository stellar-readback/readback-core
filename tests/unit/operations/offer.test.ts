// Offers on the Stellar exchange: create, change and remove
import { describe, expect, it } from "vitest";
import { offerPrice } from "../../../src/operations/offer.ts";
import { type OperationView, readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json, USDC_ISSUER } from "../../helpers/build.ts";

const USDC: Json = { credit_alphanum4: { asset_code: "USDC", issuer: USDC_ISSUER } };
const USDC_VIEW = { kind: "issued", code: "USDC", issuer: USDC_ISSUER };
const account = { address: ALICE, account: ALICE };
const read = async (body: Json): Promise<OperationView | undefined> =>
  (await readTransaction(envelope([{ source_account: null, body }], ALICE), context())).operations[0];
const sell = (change: Record<string, Json> = {}): Json => ({
  manage_sell_offer: { selling: "native", buying: USDC, amount: "1000000000", price: { n: 23, d: 200 }, offer_id: "0", ...change },
});
const buy = (change: Record<string, Json> = {}): Json => ({
  manage_buy_offer: { selling: USDC, buying: "native", buy_amount: "1000000000", price: { n: 23, d: 200 }, offer_id: "0", ...change },
});
const passive = (amount: string): Json => ({
  create_passive_sell_offer: { selling: "native", buying: USDC, amount, price: { n: 1, d: 1 } },
});

describe("offers", () => {
  it("a new sell offer: the amount is in the asset that the account gives", async () => {
    const op = await read(sell());
    expect(op?.explanation).toEqual({
      kind: "manageSellOffer", action: "create", account, offerId: null,
      selling: { kind: "native" }, buying: USDC_VIEW,
      amount: { units: "1000000000", formatted: "100", asset: { kind: "native" } },
      price: { n: 23, d: 200, formatted: "0.115", exact: true },
    });
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("a new buy offer: the amount is in the asset that the account gets", async () => {
    expect((await read(buy()))?.explanation).toMatchObject({
      kind: "manageBuyOffer", action: "create", selling: USDC_VIEW, buying: { kind: "native" },
      amount: { formatted: "100", asset: { kind: "native" } },
    });
  });

  it.each<[string, Json]>([["sell", sell({ offer_id: "77" })], ["buy", buy({ offer_id: "77" })]])("%s: an ID changes that offer", async (_name, body) => {
    expect((await read(body))?.explanation).toMatchObject({ action: "update", offerId: "77", amount: { formatted: "100" } });
  });

  it.each<[string, Json]>([
    ["sell", sell({ offer_id: "77", amount: "0" })], ["buy", buy({ offer_id: "77", buy_amount: "0" })],
  ])("%s: amount 0 removes the offer, and the price has no meaning", async (_name, body) => {
    expect((await read(body))?.explanation).toMatchObject({ action: "delete", offerId: "77", amount: null, price: null });
  });

  it("a passive sell offer is always new", async () => {
    expect((await read(passive("10000000")))?.explanation).toMatchObject({
      kind: "createPassiveSellOffer", action: "create", offerId: null, amount: { formatted: "1" },
    });
  });

  it("an offer ID larger than 2^53 stays exact", async () => {
    expect((await read(sell({ offer_id: "9223372036854775807" })))?.explanation).toMatchObject({ offerId: "9223372036854775807" });
  });

  it.each<[string, Json]>([
    ["remove an offer without an ID", sell({ amount: "0" })],
    ["an amount below 0", sell({ amount: "-1" })],
    ["a buy amount below 0", buy({ buy_amount: "-1" })],
    ["an ID below 0", sell({ offer_id: "-1" })],
    ["a price of 0", sell({ price: { n: 0, d: 1 } })],
    ["a price with 0 below the line", buy({ price: { n: 1, d: 0 } })],
    ["a price below 0", sell({ price: { n: -1, d: 1 } })],
    ["a passive offer of 0", passive("0")],
  ])("%s is not explained", async (_name, body) => {
    const op = await read(body);
    expect(op?.explanation).toBeUndefined();
    expect(op?.unexplainedReason).toBe("unknown_value");
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
  });
});

describe("offerPrice", () => {
  const MAX = 2147483647;
  it.each<[number, number, string, boolean]>([
    [1, 1, "1", true],
    [1, 2, "0.5", true],
    [1, 3, "0.3333333", false],
    [93, 10000000, "0.0000093", true],
    [1, MAX, "0.0000000004656612", false],
    [MAX, 1, "2147483647", true],
    [MAX, 2, "1073741823", false],
    [100, 3, "33.33333", false],
    [2000001, 1000000, "2.000001", true],
    [10, 5, "2", true],
  ])("%i / %i is %s", (n, d, formatted, exact) => {
    expect(offerPrice({ n, d })).toEqual({ n, d, formatted, exact });
  });
});
