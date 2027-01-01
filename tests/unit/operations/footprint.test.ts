// Tests extendFootprintTtl and restoreFootprint (readback-core issue #23).
import * as xdr from "@stellar/stellar-sdk/xdr";
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, APP, context, envelope, type Json } from "../../helpers/build.ts";

function sorobanEnvelope(ops: Json[], contractId: string): string {
  const tx = xdr.TransactionEnvelope.fromJson({
    tx: {
      tx: {
        source_account: ALICE,
        fee: 100,
        seq_num: "1",
        cond: "none",
        memo: "none",
        operations: ops,
        ext: {
          v1: {
            ext: "v0",
            resources: {
              footprint: {
                read_only: [
                  {
                    contract_data: {
                      contract: contractId,
                      key: "ledger_key_contract_instance",
                      durability: "persistent",
                    },
                  },
                ],
                read_write: [
                  {
                    contract_code: { hash: "aa".repeat(32) },
                  },
                ],
              },
              instructions: 0,
              disk_read_bytes: 0,
              write_bytes: 0,
            },
            resource_fee: "0",
          },
        },
      },
      signatures: [],
    },
  });
  return tx.toXdr("base64");
}

describe("extendFootprintTtl and restoreFootprint (#23)", () => {
  it("explains extendFootprintTtl from transaction Soroban data without converting to dates", async () => {
    const op: Json = { source_account: null, body: { extend_footprint_ttl: { ext: "v0", extend_to: 10000 } } };
    const view = await readTransaction(sorobanEnvelope([op], APP), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "extendFootprintTtl",
      account: { address: ALICE, account: ALICE },
      extendTo: 10000,
      entryCount: 2,
      contractIds: [APP],
    });
  });

  it("explains restoreFootprint from transaction Soroban data", async () => {
    const op: Json = { source_account: null, body: { restore_footprint: { ext: "v0" } } };
    const view = await readTransaction(sorobanEnvelope([op], APP), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "restoreFootprint",
      account: { address: ALICE, account: ALICE },
      entryCount: 2,
      contractIds: [APP],
    });
  });

  it("falls back to raw without throwing when transaction has no Soroban data", async () => {
    const op: Json = { source_account: null, body: { restore_footprint: { ext: "v0" } } };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toBeUndefined();
    expect(view.operations[0]?.note ?? "").not.toBe("");
    expect((view.operations[0]?.raw ?? []).length).toBeGreaterThan(0);
  });
});
