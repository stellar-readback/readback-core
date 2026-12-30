// The other tests rely on these builders, so their output is checked against the SDK.
import { Asset, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import * as b from "../helpers/build.ts";

describe("test builders", () => {
  const node = { contract: b.APP, fn: "go", args: [b.addr(b.ALICE), b.i128(5)], children: [{ contract: b.TOKEN, fn: "burn", args: [] }] };

  it("makes envelopes that the SDK can parse", () => {
    const auth = [
      b.authEntry(b.credentials.source(), b.invocationJson(node)),
      b.authEntry(b.credentials.legacy(b.BOB), b.invocationJson(node)),
      b.authEntry(b.credentials.v2(b.BOB), b.invocationJson(node)),
      b.authEntry(b.credentials.delegates(b.BOB, b.CAROL), b.invocationJson(node)),
    ];
    const text = b.envelope([b.invokeOp(node, auth, b.BOB), b.paymentOp(b.BOB, "10000000")]);
    expect(TransactionBuilder.fromXdr(text, b.PUBLIC).operations).toHaveLength(2);
    expect(TransactionBuilder.fromXdr(b.feeBump([b.paymentOp(b.BOB, "1")], b.ALICE, b.CAROL), b.PUBLIC)).toBeDefined();
  });

  it("makes both types of authorization preimage", () => {
    const decode = (text: string) => xdr.HashIdPreimage.fromXdr(text, "base64").type;
    expect(decode(b.preimageWithAddress(b.ALICE, b.invocationJson(node)))).toBe("envelopeTypeSorobanAuthorizationWithAddress");
    expect(decode(b.legacyPreimage(b.invocationJson(node)))).toBe("envelopeTypeSorobanAuthorization");
  });

  it("uses correct pairs of contract ID and asset", () => {
    expect(Asset.native().contractId(b.PUBLIC)).toBe(b.XLM_SAC);
    expect(new Asset("USDC", b.USDC_ISSUER).contractId(b.PUBLIC)).toBe(b.USDC_SAC);
  });

  it("makes muxed addresses", () => {
    expect(b.muxedAccount(2, 9n)).toMatch(/^M[A-Z2-7]{68}$/);
    expect(b.val(b.addr(b.muxedAccount(2, 9n))).toJson()).toEqual({ address: b.muxedAccount(2, 9n) });
    expect(b.muxedContractVal(4, 9n).type).toBe("scvAddress");
  });

  it("makes contract interfaces", () => {
    expect(b.fnSpec("f", [["a", b.vecOf(b.tupleOf("i128", b.optionOf("u64")))], ["m", b.mapOf("symbol", b.udt("S"))]]).type).toBe("scSpecEntryFunctionV0");
    expect(b.structSpec("S", [["0", "address"]]).type).toBe("scSpecEntryUdtStructV0");
    expect(b.enumSpec("E").type).toBe("scSpecEntryUdtEnumV0");
  });
});
