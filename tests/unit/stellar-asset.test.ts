// SEP 5.3: Stellar Asset Contracts
import { describe, expect, it } from "vitest";
import { type ContractInfo, readInvocation, type TokenMetadata } from "../../src/index.ts";
import { call } from "../helpers/app.ts";
import {
  addr, ALICE, BOB, contract, context, i128, type Json, muxedAccount, TESTNET, USDC, USDC_ISSUER, USDC_SAC, val, XLM_SAC,
} from "../helpers/build.ts";
import { described, expectNoLeak, expectRaw } from "../helpers/expect.ts";

const read = (id: string, asset: string, fn: string, args: Json[], tokens: TokenMetadata[] = [], passphrase?: string) =>
  readInvocation(
    { contract: id, functionName: fn, args: args.map(val) },
    context({ contracts: { [id]: { kind: "stellar_asset", asset } }, tokens: { [id]: tokens }, ...(passphrase ? { passphrase } : {}) }),
  );
const lines = (view: Awaited<ReturnType<typeof read>>) => described(view).fields.map(({ label, value }) => [label, value]);
const TRANSFER = [addr(ALICE), addr(BOB), i128(50_000_000)];

describe("the four built-in functions", () => {
  it("transfer of the native asset", async () => {
    const view = await read(XLM_SAC, "native", "transfer", TRANSFER);
    expect(described(view).intent).toBe("Send tokens");
    expect(lines(view)).toEqual([["Amount", "5 XLM"], ["Recipient", BOB], ["From", ALICE]]);
    expect(view.raw.map((line) => line.value)).toEqual([ALICE, BOB, "50000000"]);
    expect(described(view).omitted).toBe(0);
  });

  it("transfer of an issued asset shows the full issuer", async () => {
    const view = await read(USDC_SAC, USDC, "transfer", TRANSFER);
    expect(lines(view)[0]).toEqual(["Amount", `5 ${USDC}`]);
  });

  it("approve", async () => {
    const view = await read(XLM_SAC, "native", "approve", [addr(ALICE), addr(BOB), i128(0), { u32: 0 }]);
    expect(described(view).intent).toBe("Approve token spending");
    expect(lines(view)).toEqual([["Spender", BOB], ["Allowance", "0 XLM"], ["Expires (ledger)", "0"], ["Owner", ALICE]]);
  });

  it("burn", async () => {
    const view = await read(USDC_SAC, USDC, "burn", [addr(ALICE), i128(1)]);
    expect(described(view).intent).toBe("Burn tokens");
    expect(lines(view)).toEqual([["Amount", `0.0000001 ${USDC}`], ["From", ALICE]]);
  });

  it("trust shows the asset next to the contract", async () => {
    const view = await read(USDC_SAC, USDC, "trust", [addr(ALICE)]);
    expect(described(view).intent).toBe("Add trustline");
    expect(lines(view)).toEqual([["Account", ALICE]]);
    expect(view.assetLabel).toContain("USDC");
    expect(view.assetLabel).toContain(USDC_ISSUER);
  });

  it("transfer accepts a muxed recipient and shows its full address", async () => {
    const muxed = muxedAccount(2, 77n);
    expect(lines(await read(XLM_SAC, "native", "transfer", [addr(ALICE), addr(muxed), i128(1)]))[1]).toEqual(["Recipient", muxed]);
  });
});

describe("the asset facts come only from the checked asset", () => {
  it("token metadata cannot change the code or the scale", async () => {
    const hostile: TokenMetadata[] = [{ decimals: 2, symbol: "FAKE", source: "contract" }, { decimals: 3, symbol: "FAKE", source: "curated" }];
    const view = await read(XLM_SAC, "native", "transfer", TRANSFER, hostile);
    expect(lines(view)[0]).toEqual(["Amount", "5 XLM"]);
    expect(described(view).fields[0]?.unverified ?? false).toBe(false);
  });

  it.each<[string, string, string]>([
    ["a contract that says it is USDC", contract(33), USDC],
    ["a contract that says it is native", contract(33), "native"],
    ["the native contract with another name", XLM_SAC, USDC],
    ["the USDC contract with another issuer", USDC_SAC, `USDC:${ALICE}`],
    ["the USDC contract with another code", USDC_SAC, `USDT:${USDC_ISSUER}`],
    ["the native contract with an issued XLM", XLM_SAC, `XLM:${USDC_ISSUER}`],
    ["code with no issuer", USDC_SAC, "USDC"],
    ["empty asset", USDC_SAC, ""],
    ["bad issuer", USDC_SAC, "USDC:GABC"],
    ["code that is too long", USDC_SAC, `USDCUSDCUSDCUSDC:${USDC_ISSUER}`],
    ["__proto__", USDC_SAC, "__proto__"],
  ])("asset_mismatch: %s", async (_name, id, asset) => {
    const view = await read(id, asset, "transfer", TRANSFER);
    expectRaw(view, "asset_mismatch", ["Send tokens", "Recipient"]);
    expect(view.assetLabel).toBeUndefined();
    expect(view.raw.map((line) => line.value)).toEqual([ALICE, BOB, "50000000"]);
  });

  it("asset_mismatch: the correct asset on the other network", async () => {
    expectRaw(await read(XLM_SAC, "native", "transfer", TRANSFER, [], TESTNET), "asset_mismatch");
  });
});

describe("the argument check for positional types", () => {
  const muxed = addr(muxedAccount(1, 1n));
  it.each<[string, string, Json[]]>([
    ["transfer with 2 arguments", "transfer", TRANSFER.slice(0, 2)],
    ["transfer with 4 arguments", "transfer", [...TRANSFER, i128(1)]],
    ["transfer with a u64 amount", "transfer", [addr(ALICE), addr(BOB), { u64: "1" }]],
    ["transfer from a muxed account", "transfer", [muxed, addr(BOB), i128(1)]],
    ["approve with a muxed spender", "approve", [addr(ALICE), muxed, i128(1), { u32: 1 }]],
    ["approve with a u64 ledger", "approve", [addr(ALICE), addr(BOB), i128(1), { u64: "1" }]],
    ["burn with text", "burn", [addr(ALICE), { string: "1" }]],
    ["trust with no argument", "trust", []],
  ])("%s", async (_name, fn, args) => {
    expectRaw(await read(XLM_SAC, "native", fn, args), "argument_mismatch", ["Send tokens", "Approve token", "Burn tokens", "Add trustline"]);
  });

  it.each(["mint", "transfer_from", "burn_from", "clawback", "set_admin", "set_authorized", "constructor", "Transfer"])(
    "sac_function_not_covered: %s", async (fn) => {
      expectRaw(await read(XLM_SAC, "native", fn, TRANSFER), "sac_function_not_covered", ["Send tokens"]);
    },
  );
});

describe("a Stellar asset as the token of another contract", () => {
  const pay = (id: string, info: ContractInfo) => call(
    "pay", [addr(ALICE), addr(id), i128(10_000_000)],
    [{ path: ["amount"], label: "You pay", format: "amount", token: { path: ["token"] } }], {},
    { contracts: { [id]: info }, tokens: { [id]: [{ decimals: 2, symbol: "FAKE", source: "contract" }] } },
  );

  it("uses 7 decimals and the asset code", async () => {
    expect(described(await pay(XLM_SAC, { kind: "stellar_asset", asset: "native" })).fields[0]?.value).toBe("1 XLM");
    expect(described(await pay(USDC_SAC, { kind: "stellar_asset", asset: USDC })).fields[0]?.value).toBe(`1 ${USDC}`);
  });

  it("never shows the claimed code of a false asset", async () => {
    const view = await pay(contract(33), { kind: "stellar_asset", asset: USDC });
    if (view.described) expect(JSON.stringify(view)).not.toContain("USDC");
    else expectNoLeak(view, ["USDC", "You pay"]);
  });
});
