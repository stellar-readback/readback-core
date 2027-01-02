// Unit tests for examples/wallet-kit/index.ts (Idea #2).
import { describe, expect, it } from "vitest";
import { createWalletClearSigner } from "../../examples/wallet-kit/index.ts";
import { addr, ALICE, BOB, envelope, i128, invokeOp, USDC, USDC_SAC } from "../helpers/build.ts";

const MAINNET = "Public Global Stellar Network ; September 2015";

describe("createWalletClearSigner", () => {
  it("explains a Stellar Asset Contract transfer for stellar_signXDR", async () => {
    const signer = createWalletClearSigner({
      networkPassphrase: MAINNET,
      resolver: {
        contract: async (id) => (id === USDC_SAC ? { kind: "stellar_asset", asset: USDC } : { kind: "unresolved", reason: "contract_unresolved" }),
        token: async () => [],
      },
      descriptors: { find: async () => null },
    });

    const xdr = envelope([invokeOp({ contract: USDC_SAC, fn: "transfer", args: [addr(ALICE), addr(BOB), i128(10_000_000)] })], ALICE);
    const prompt = await signer.explainSignXdr(xdr);

    expect(prompt.kind).toBe("stellar_signXDR");
    expect(prompt.hasUnexplained).toBe(false);
    expect(prompt.operations).toHaveLength(1);
    expect(prompt.operations[0]?.sentence).toContain("1 USDC");
    expect(prompt.operations[0]?.raw.length).toBeGreaterThan(0);
  });

  it("marks hasUnexplained when a contract has no descriptor", async () => {
    const signer = createWalletClearSigner({
      networkPassphrase: MAINNET,
      resolver: {
        contract: async () => ({ kind: "unresolved", reason: "contract_unresolved" }),
        token: async () => [],
      },
      descriptors: { find: async () => null },
    });

    const xdr = envelope([invokeOp({ contract: USDC_SAC, fn: "transfer", args: [addr(ALICE), addr(BOB), i128(10_000_000)] })], ALICE);
    const prompt = await signer.explainSignXdr(xdr);

    expect(prompt.hasUnexplained).toBe(true);
    expect(prompt.operations[0]?.described).toBe(false);
    expect(prompt.operations[0]?.cautions[0]).toContain("contract_unresolved");
  });
});
