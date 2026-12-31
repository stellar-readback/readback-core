// Path payments: an exact amount on one side, and a limit on the other side
import { describe, expect, it } from "vitest";
import { type OperationView, readTransaction } from "../../../src/index.ts";
import { ALICE, BOB, CAROL, context, envelope, type Json, muxedAccount, USDC_ISSUER } from "../../helpers/build.ts";

const USDC: Json = { credit_alphanum4: { asset_code: "USDC", issuer: USDC_ISSUER } };
const EURC: Json = { credit_alphanum4: { asset_code: "EURC", issuer: CAROL } };
const read = async (body: Json): Promise<OperationView | undefined> =>
  (await readTransaction(envelope([{ source_account: null, body }], ALICE), context())).operations[0];
const strictSend = (change: Record<string, Json> = {}): Json => ({
  path_payment_strict_send: {
    send_asset: "native", send_amount: "100000000", destination: BOB, dest_asset: USDC, dest_min: "11500000", path: [EURC], ...change,
  },
});
const strictReceive = (change: Record<string, Json> = {}): Json => ({
  path_payment_strict_receive: {
    send_asset: "native", send_max: "100000000", destination: BOB, dest_asset: USDC, dest_amount: "11500000", path: [], ...change,
  },
});

describe("path payments", () => {
  it("strict send: an exact amount goes out, and the receiver gets at least the minimum", async () => {
    const op = await read(strictSend());
    expect(op?.explanation).toEqual({
      kind: "pathPaymentStrictSend",
      from: { address: ALICE, account: ALICE },
      to: { address: BOB, account: BOB },
      send: { units: "100000000", formatted: "10", asset: { kind: "native" } },
      receiveMin: { units: "11500000", formatted: "1.15", asset: { kind: "issued", code: "USDC", issuer: USDC_ISSUER } },
      path: [{ kind: "issued", code: "EURC", issuer: CAROL }],
    });
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("strict receive: the receiver gets an exact amount, and the sender pays at most the maximum", async () => {
    expect((await read(strictReceive()))?.explanation).toEqual({
      kind: "pathPaymentStrictReceive",
      from: { address: ALICE, account: ALICE },
      to: { address: BOB, account: BOB },
      sendMax: { units: "100000000", formatted: "10", asset: { kind: "native" } },
      receive: { units: "11500000", formatted: "1.15", asset: { kind: "issued", code: "USDC", issuer: USDC_ISSUER } },
      path: [],
    });
  });

  it("a muxed receiver gives the M address and the G address", async () => {
    const muxed = muxedAccount(2, 42n);
    expect((await read(strictSend({ destination: muxed })))?.explanation).toMatchObject({ to: { address: muxed, account: BOB } });
  });

  it.each<[string, Json]>([
    ["strict send of 0", strictSend({ send_amount: "0" })],
    ["strict send with a minimum below 0", strictSend({ dest_min: "-1" })],
    ["strict receive of 0", strictReceive({ dest_amount: "0" })],
    ["strict receive with a maximum below 0", strictReceive({ send_max: "-1" })],
  ])("%s is not explained", async (_name, body) => {
    const op = await read(body);
    expect(op?.explanation).toBeUndefined();
    expect(op?.unexplainedReason).toBe("unknown_value");
    expect((op?.raw ?? []).length).toBeGreaterThan(0);
  });
});
