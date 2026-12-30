// SEP 4.1, 4.2, 5.1 and 6: which calls are described, and the raw fallback
import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { type ContractInfo, en, readInvocation, toSentence } from "../../src/index.ts";
import { APP_SPEC, call, field, INTENT, LABEL, SECRETS, sendToken, world } from "../helpers/app.ts";
import {
  addr, ALICE, APP, APP_HASH, BOB, context, document, fnSpec, hashOf, i128, type Json, TOKEN, USDC, USDC_SAC, val, vals, type World,
} from "../helpers/build.ts";
import { described, expectNoLeak, expectRaw } from "../helpers/expect.ts";

const ONE = { one: { intent: INTENT, fields: [{ path: ["arg"], label: LABEL }] } };
const read = (more: World, functionName = "one", args: Json[] = [i128(5)]) =>
  readInvocation({ contract: APP, functionName, args: args.map(val) }, context(world(ONE, more)));
const app = (info: ContractInfo): World => ({ contracts: { [APP]: info } });
const doc = (text: string): World => ({ descriptors: { [APP_HASH]: text } });

describe("a described call", () => {
  it("shows the contract, function, intent, fields in order, and the raw call", async () => {
    const view = described(await call("pay", [addr(ALICE), addr(TOKEN), i128(5)], [
      { path: ["amount"], label: "Second" }, { path: ["user"], label: "First" },
    ]));
    expect(view).toMatchObject({ contract: APP, functionName: "pay", intent: INTENT });
    expect(view.fields.map(({ label, value }) => [label, value])).toEqual([["Second", "5"], ["First", ALICE]]);
    expect(view.raw.map(({ label, value }) => [label, value])).toEqual([["user", ALICE], ["token", TOKEN], ["amount", "5"]]);
    expect(view.omitted).toBe(1); // token
  });

  it("counts the parameters that are not listed", async () => {
    const args = [addr(ALICE), addr(TOKEN), i128(5)];
    expect(described(await call("pay", args, [])).omitted).toBe(3);
    expect(described(await call("pay", args, [field(["user"]), field(["token"]), field(["amount"])])).omitted).toBe(0);
  });
});

describe("a raw call has a reason and shows no label", () => {
  it("no_descriptor: the source has nothing for this hash", async () => {
    const ctx = context({ contracts: { [APP]: { kind: "wasm", wasmHash: APP_HASH, spec: APP_SPEC } } });
    const view = await readInvocation({ contract: APP, functionName: "one", args: vals(i128(5)) }, ctx);
    expectRaw(view, "no_descriptor");
    expect(view).toMatchObject({ contract: APP, functionName: "one", raw: [{ label: "arg", value: "5" }] });
  });

  it("no_descriptor: the document does not have this function", async () => {
    expectRaw(await read({}, "list", [{ vec: [] }]), "no_descriptor", SECRETS);
  });

  it.each(["constructor", "toString", "valueOf", "__proto__"])("no_descriptor: %s is not found by accident", async (name) => {
    const spec = [...APP_SPEC, fnSpec(name, [["arg", "i128"]])];
    expectRaw(await read(app({ kind: "wasm", wasmHash: APP_HASH, spec }), name), "no_descriptor", SECRETS);
  });

  it.each<[string, string]>([
    ["empty text", ""],
    ["text that is not JSON", `${INTENT} {`],
    ["a duplicate key", document(ONE).replace('"version":1', '"version":1,"version":1')],
    ["an unknown version", document(ONE).replace('"version":1', '"version":2')],
    ["an unknown key in the function", document({ one: { ...ONE.one, extra: LABEL } })],
    ["an unknown input", document({ one: { intent: INTENT, fields: [{ path: ["none"], label: LABEL }] } })],
    ["a hostile intent", document({ one: { ...ONE.one, intent: `${INTENT}\u202e` } })],
  ])("invalid_descriptor: %s", async (_name, text) => {
    expectRaw(await read(doc(text)), "invalid_descriptor", SECRETS);
  });

  it("does not use a document for another Wasm (SEP 4.2)", async () => {
    const view = await read(doc(document(ONE, hashOf(0xcc))));
    expect(view.described).toBe(false);
    expectNoLeak(view, SECRETS);
  });

  it("contract_unresolved", async () => {
    expectRaw(await read(app({ kind: "unresolved", reason: "contract_unresolved" })), "contract_unresolved", SECRETS);
  });

  it("state_changed_since", async () => {
    expectRaw(await read(app({ kind: "unresolved", reason: "state_changed_since" })), "state_changed_since", SECRETS);
  });

  it("spec_missing", async () => {
    const view = await read(app({ kind: "wasm", wasmHash: APP_HASH, spec: null }));
    expectRaw(view, "spec_missing", SECRETS);
    expect(view.raw).toMatchObject([{ value: "5" }]);
  });

  it("keeps every argument in full", async () => {
    const long = "x".repeat(5_000);
    const view = await read(app({ kind: "unresolved", reason: "contract_unresolved" }), "one", [addr(ALICE), { string: long }, i128(2n ** 100n), "void"]);
    expect(view.raw).toHaveLength(4);
    expect(view.raw[0]?.value).toBe(ALICE);
    expect(view.raw[1]?.value).toContain(long);
    expect(view.raw[2]?.value).toBe("1267650600228229401496703205376");
    expect(view.raw[3]?.value).not.toBe("");
  });
});

describe("token metadata of a Wasm token (SEP 3.1)", () => {
  const amountOf = async (...tokens: Parameters<typeof sendToken>[0]) => described(await sendToken(tokens)).fields[0];

  it("a curated token is scaled and not marked", async () => {
    const line = await amountOf({ decimals: 7, symbol: "POOL", source: "curated" });
    expect(line).toMatchObject({ label: "Amount", value: "25 POOL" });
    expect(line?.unverified ?? false).toBe(false);
    expect(line?.unscaled ?? false).toBe(false);
  });

  it("metadata from the contract is marked as unverified", async () => {
    expect(await amountOf({ decimals: 7, symbol: "XLM", source: "contract" })).toMatchObject({ value: "25 XLM", unverified: true });
  });

  it("the curated symbol wins in each order", async () => {
    const curated = { decimals: 7, symbol: "POOL", source: "curated" } as const;
    const own = { decimals: 7, symbol: "USDC", source: "contract" } as const;
    expect((await amountOf(curated, own))?.value).toBe("25 POOL");
    expect((await amountOf(own, curated))?.value).toBe("25 POOL");
  });

  it("no symbol gives the contract ID", async () => {
    expect((await amountOf({ decimals: 7, symbol: null, source: "curated" }))?.value).toBe(`25 ${TOKEN}`);
  });

  it("no decimals gives raw units", async () => {
    // The token is the called contract: the public case `tuple-struct-by-index` gives no contract ID here.
    expect(await amountOf()).toMatchObject({ value: "250000000 (raw units)", unscaled: true });
  });

  it("no decimals and no symbol for another token gives raw units and its contract ID (SEP 3.1, PRD R9)", async () => {
    const fields = [field(["amount"], { format: "amount", token: { path: ["token"] } })];
    const view = described(await call("pay", [addr(ALICE), addr(TOKEN), i128(5)], fields));
    expect(view.fields[0]).toMatchObject({ value: `5 (raw units) ${TOKEN}`, unscaled: true });
  });

  it.each([39, 255, -1, 1.5, Number.NaN])("decimals of %d are not used", async (decimals) => {
    const line = await amountOf({ decimals, symbol: null, source: "contract" });
    expect(line?.unscaled).toBe(true);
    expect(line?.value).toContain("250000000 (raw units)");
  });

  it("38 decimals are used", async () => {
    const view = described(await sendToken([{ decimals: 38, symbol: "BIG", source: "curated" }], 1n));
    expect(view.fields[0]?.value).toBe(`0.${"0".repeat(37)}1 BIG`);
  });

  it("decimals_disagree: no source is used", async () => {
    const view = await sendToken([
      { decimals: 7, symbol: "POOL", source: "curated" }, { decimals: 6, symbol: "POOL", source: "contract" },
    ]);
    expectRaw(view, "decimals_disagree", ["Send tokens", "Recipient", "POOL"]);
    expect(view.raw.at(-1)).toMatchObject({ label: "amount", value: "250000000" });
  });

  it("one source with no decimals does not disagree", async () => {
    const line = await amountOf({ decimals: null, symbol: "POOL", source: "curated" }, { decimals: 7, symbol: "POOL", source: "contract" });
    expect(line).toMatchObject({ value: "25 POOL", unverified: true });
  });

  it.each([
    ["empty", ""], ["right-to-left override", "USD\u202eC"], ["zero width", "USD\u200bC"], ["line end", "USDC\nFrom: X"], ["tab", "US\tDC"],
    ["NUL", "USDC\u0000"], ["terminal escape", "\u001b[2JUSDC"], ["Cyrillic", "U\u0405DC"], ["replacement character", "USDC\ufffd"], ["DEL", "USDC\u007f"],
  ])("bad_symbol: %s", async (_name, symbol) => {
    for (const source of ["curated", "contract"] as const) {
      const view = await sendToken([{ decimals: 7, symbol, source }]);
      expectRaw(view, "bad_symbol", ["Send tokens", "Recipient"]);
      if (symbol) expectNoLeak(view, [symbol]);
    }
  });

  it("a very long symbol is cut with an ellipsis, and the amount stays", async () => {
    const value = (await amountOf({ decimals: 7, symbol: "A".repeat(100_000), source: "contract" }))?.value ?? "";
    expect(value).toMatch(/^25 A+(…|\.\.\.)$/);
    expect(value.length).toBeLessThanOrEqual(64);
  });

  it("sets tokenContract on amount fields and marks an unverified symbol with spaces in the sentence (CORE-7)", async () => {
    const view = described(await sendToken([{ decimals: 7, symbol: "USDC to a friend", source: "contract" }]));
    expect(view.fields[0]).toMatchObject({
      label: "Amount",
      value: "25 USDC to a friend",
      unverified: true,
      tokenContract: TOKEN,
    });
    const shortId = `${TOKEN.slice(0, 4)}…${TOKEN.slice(-4)}`;
    expect(toSentence(view, en)).toContain(`25 USDC to a friend (unverified, ${shortId})`);
  });

  it("sets tokenContract for another token referenced by path, and a Stellar asset has no unverified mark (CORE-7)", async () => {
    const fields = [field(["amount"], { format: "amount", token: { path: ["token"] } })];
    const view = described(await call("pay", [addr(ALICE), addr(TOKEN), i128(50_000_000)], fields, {}, {
      tokens: { [TOKEN]: [{ decimals: 7, symbol: "POOL", source: "curated" }] },
    }));
    expect(view.fields[0]).toMatchObject({ value: "5 POOL", tokenContract: TOKEN });
    expect(view.fields[0]?.unverified ?? false).toBe(false);

    const sacView = described(await readInvocation(
      { contract: USDC_SAC, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(50_000_000))] },
      context({ contracts: { [USDC_SAC]: { kind: "stellar_asset", asset: USDC } } }),
    ));
    expect(sacView.fields[0]).toMatchObject({ tokenContract: USDC_SAC });
    expect(toSentence(sacView, en)).not.toContain("unverified");
  });
});

describe("authAddress on described calls (CORE-8)", () => {
  it("sets authAddress to the address at the auth path for a Wasm transfer", async () => {
    const view = described(await sendToken([{ decimals: 7, symbol: "POOL", source: "curated" }]));
    expect(view.authAddress).toBe(ALICE);
  });

  it("sets authAddress for a Stellar asset transfer", async () => {
    const view = described(await readInvocation(
      { contract: USDC_SAC, functionName: "transfer", args: [val(addr(ALICE)), val(addr(BOB)), val(i128(50_000_000))] },
      context({ contracts: { [USDC_SAC]: { kind: "stellar_asset", asset: USDC } } }),
    ));
    expect(view.authAddress).toBe(ALICE);
  });

  it("omits authAddress when the rule has no auth path", async () => {
    const view = described(await call("pay", [addr(ALICE), addr(TOKEN), i128(5)], [field(["amount"])]));
    expect(view.authAddress).toBeUndefined();
  });
});

describe("hostile argument values", () => {
  // Made with constructors, because the JSON builder of the SDK does not accept these values.
  const raw = (value: xdr.ScVal) => readInvocation({ contract: APP, functionName: "one", args: [value] }, context());

  it("shows a value with 350 levels", async () => {
    let value: xdr.ScVal = xdr.ScVal.scvVoid();
    for (let i = 0; i < 350; i++) value = xdr.ScVal.scvVec([value]);
    expect(xdr.ScVal.validateXdr(value.toXdr())).toBe(true); // the decoder accepts this depth, so it can occur
    expect((await raw(value)).raw).toHaveLength(1);
  });

  it("shows a vector and a map with no content", async () => {
    for (const value of [xdr.ScVal.scvVec(null), xdr.ScVal.scvMap(null)]) expect((await raw(value)).raw[0]?.value).toBeTruthy();
  });

  it.each([
    ["text", (text: string) => xdr.ScVal.scvString(text)],
    ["a symbol", (text: string) => xdr.ScVal.scvSymbol(text)],
    ["text in a vector", (text: string) => xdr.ScVal.scvVec([xdr.ScVal.scvString(text)])],
  ])("keeps control and right-to-left characters out of raw lines: %s", async (_name, make) => {
    const value = (await raw(make("a\u202eb\u001b[2J\nTo: X"))).raw[0]?.value ?? "";
    // eslint-disable-next-line no-control-regex
    expect(value).not.toMatch(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/);
    expect(value).toContain("To: X"); // the text itself is not lost
  });

  it("text that is not UTF-8 stays different from other text", async () => {
    const value = async (byte: number) => (await raw(xdr.ScVal.scvString(new Uint8Array([0x41, byte])))).raw[0]?.value;
    expect(await value(0xff)).not.toBe(await value(0xfe)); // PRD R5, S3: the full value is available
  });

  it("text cannot look like an address or a number", async () => {
    const value = async (item: xdr.ScVal) => (await raw(item)).raw[0]?.value;
    expect(await value(xdr.ScVal.scvString(ALICE))).not.toBe(await value(val(addr(ALICE))));
    expect(await value(xdr.ScVal.scvString("5"))).not.toBe(await value(val(i128(5))));
  });
});
