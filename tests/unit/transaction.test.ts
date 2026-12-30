// PRD R1, R2, R13 and S4: readTransaction, readAuthPreimage and bad XDR
import { Keypair, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readAuthPreimage, ReadbackError, readTransaction, SEP_COMMIT } from "../../src/index.ts";
import {
  ALICE, BOB, contract, context, envelope, feeBump, i128, invocationJson, invokeOp, type Json, legacyPreimage, muxedAccount, paymentOp, sha256,
} from "../helpers/build.ts";
import { asText, expectRaw, expectReadbackError } from "../helpers/expect.ts";

const CALL = { contract: contract(50), fn: "go", args: [i128(5)] };

it("records the SEP commit", () => {
  expect(SEP_COMMIT).toBe("19e64bc5f3f48b5ee204181e1745c24640f58653");
});

describe("operations", () => {
  it("an explained classic payment has explanation and raw, and an unexplained classic operation has a note and raw", async () => {
    const sellOffer: Json = {
      source_account: null,
      body: {
        manage_sell_offer: {
          selling: "native",
          buying: { credit_alphanum4: { asset_code: "USDC", issuer: BOB } },
          amount: "10000000",
          price: { n: 1, d: 2 },
          offer_id: "0",
        },
      },
    };
    const view = await readTransaction(envelope([paymentOp(BOB, "10000000"), sellOffer]), context());
    expect(view.source).toBe(ALICE);
    expect(view.feeSource).toBeUndefined();
    expect(view.operations).toHaveLength(2);
    expect(view.operations[0]).toMatchObject({ index: 0, source: null, auth: [], explanation: { kind: "payment" } });
    expect(view.operations[0]?.invocation).toBeUndefined();
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
    expect(view.operations[0]?.type).toMatch(/payment/i);
    expect(view.operations[1]?.explanation).toBeUndefined();
    expect(view.operations[1]?.note ?? "").not.toBe("");
    expect((view.operations[1]?.raw ?? []).length).toBeGreaterThan(0);
  });

  it("a contract call in a transaction is read", async () => {
    const view = await readTransaction(envelope([invokeOp(CALL, [], BOB)]), context());
    expect(view.operations[0]).toMatchObject({ index: 0, source: BOB });
    expectRaw(view.operations[0]?.invocation, "contract_unresolved");
  });

  it.each(["upload_contract_wasm", "create_contract"])("host function %s has a note, not a description", async (kind) => {
    const host: Record<string, Json> = {
      upload_contract_wasm: { upload_contract_wasm: "0061736d" },
      create_contract: { create_contract: {
        contract_id_preimage: { address: { address: ALICE, salt: "00".repeat(32) } }, executable: { wasm: "ab".repeat(32) },
      } },
    };
    const op: Json = { source_account: null, body: { invoke_host_function: { host_function: host[kind] ?? null, auth: [] } } };
    const view = await readTransaction(envelope([op]), context());
    expect(view.operations[0]?.invocation).toBeUndefined();
    expect(view.operations[0]?.note ?? "").not.toBe("");
  });

  it("keeps the order of operations", async () => {
    const view = await readTransaction(envelope([paymentOp(BOB, "1"), paymentOp(BOB, "2"), paymentOp(BOB, "3")]), context());
    expect(view.operations.map((operation) => operation.index)).toEqual([0, 1, 2]);
  });

  it("gives the same operations for a V0 and a V1 transaction with the same operations", async () => {
    const operations = [paymentOp(BOB, "10000000"), invokeOp(CALL)];
    const v0 = xdr.TransactionEnvelope.fromJson({
      tx_v0: {
        tx: {
          source_account_ed25519: "01".repeat(32),
          fee: 100,
          seq_num: "1",
          time_bounds: null,
          memo: "none",
          operations,
          ext: "v0",
        },
        signatures: [],
      },
    }).toXdr("base64");
    const v1 = envelope(operations, ALICE);
    const v0View = await readTransaction(v0, context());
    const v1View = await readTransaction(v1, context());
    expect(v0View.source).toBe(ALICE);
    expect(v0View.feeSource).toBeUndefined();
    expect(v0View.operations).toEqual(v1View.operations);
  });
});

describe("bad XDR throws a ReadbackError", () => {
  const good = envelope([invokeOp(CALL)]);
  const deep = (levels: number): string => {
    // An envelope with nested vectors in one argument, made from bytes, because the SDK cannot make it.
    const marker = "f".repeat(16);
    const hex = xdr.TransactionEnvelope.fromXdr(envelope([invokeOp({ ...CALL, args: [{ u64: BigInt(`0x${marker}`).toString() }] })]), "base64").toXdr("hex");
    const level = "00000010" + "00000001" + "00000001"; // SCV_VEC, present, one element
    return Buffer.from(hex.replace(`00000005${marker}`, `${level.repeat(levels)}00000001`), "hex").toString("base64");
  };

  it.each<[string, string]>([
    ["empty text", ""],
    ["spaces", "   "],
    ["text", "this is not XDR"],
    ["characters that are not ASCII", "é漢😀"],
    ["base64 of other bytes", Buffer.from("hello world!").toString("base64")],
    ["a cut envelope", Buffer.from(Buffer.from(good, "base64").subarray(0, -8)).toString("base64")],
    ["bytes after the envelope", Buffer.concat([Buffer.from(good, "base64"), Buffer.from([0, 0, 0, 0])]).toString("base64")],
    ["a preimage in place of an envelope", legacyPreimage(invocationJson(CALL))],
    ["a list that is said to have 4 billion items", "AAAAAgAAAAD/////////////////////"],
    ["a call with 100000 levels", deep(100_000)],
  ])("readTransaction: %s", async (_name, text) => {
    await expectReadbackError(readTransaction(text, context()));
  });

  it("the builder for deep calls is correct at 3 levels", async () => {
    const view = await readTransaction(deep(3), context());
    expect(view.operations[0]?.invocation?.raw).toHaveLength(1);
  });

  it.each<[string, string]>([
    ["empty text", ""],
    ["an envelope in place of a preimage", good],
    ["a preimage of another type", xdr.HashIdPreimage.fromJson({
      op_id: { source_account: ALICE, seq_num: "1", op_num: 0 },
    }).toXdr("base64")],
  ])("readAuthPreimage: %s", async (_name, text) => {
    await expectReadbackError(readAuthPreimage(text, context()));
  });

  it("a preimage of another type also gives its own code, not a decoder error", async () => {
    const other = xdr.HashIdPreimage.fromJson({ op_id: { source_account: ALICE, seq_num: "1", op_num: 0 } }).toXdr("base64");
    expect(await expectReadbackError(readAuthPreimage(other, context()))).toBeInstanceOf(ReadbackError);
  });

  it("the message does not repeat a secret key", async () => {
    const secret = Keypair.random().secret();
    const error = await expectReadbackError(readTransaction(secret, context()));
    expect(`${error.message} ${asText(error)} ${String(error.stack)}`).not.toContain(secret);
  });
});

describe("credentials of an unknown type", () => {
  it("are never described", async () => {
    const auth: Json = { credentials: "source_account", root_invocation: invocationJson(CALL) };
    const hex = Buffer.from(envelope([invokeOp({ ...CALL, args: [] }, [auth])]), "base64").toString("hex");
    // credentials type 0, then function type 0, then address type 1 of the contract
    const changed = hex.replace(/00000000(0000000000000001(?:32){32})(?![\s\S]*(?:32){32})/, "00000063$1");
    expect(changed).not.toBe(hex);
    const result = await readTransaction(Buffer.from(changed, "hex").toString("base64"), context()).catch((error: unknown) => error);
    if (result instanceof Error) expect(result.name).toBe("ReadbackError");
    else expect(asText(result)).toContain("unsupported_credentials");
  });
});

describe("the fee source", () => {
  it("is separate from the source", async () => {
    const view = await readTransaction(feeBump([paymentOp(BOB, "1")], ALICE, BOB), context());
    expect(view).toMatchObject({ source: ALICE, feeSource: BOB });
  });

  it("a muxed source keeps its full address or its account", async () => {
    const muxed = muxedAccount(1, 3n);
    expect([muxed, ALICE]).toContain((await readTransaction(envelope([paymentOp(BOB, "1")], muxed), context())).source);
  });
});

it("sha256 of the test helper is correct", () => {
  expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
