// Tests manageData explanation (readback-core issue #18).
import { describe, expect, it } from "vitest";
import { readTransaction } from "../../../src/index.ts";
import { ALICE, context, envelope, type Json } from "../../helpers/build.ts";

describe("manageData (#18)", () => {
  it("explains setting a printable text value", async () => {
    const op: Json = {
      source_account: null,
      body: { manage_data: { data_name: "greeting", data_value: Buffer.from("hello world").toString("hex") } },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "manageData",
      account: { address: ALICE, account: ALICE },
      name: "greeting",
      action: "set",
      value: { encoding: "text", text: "hello world" },
    });
  });

  it("explains deleting a data entry distinctly from setting", async () => {
    const op: Json = {
      source_account: null,
      body: { manage_data: { data_name: "old_key", data_value: null } },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "manageData",
      account: { address: ALICE, account: ALICE },
      name: "old_key",
      action: "delete",
      value: null,
    });
  });

  it("formats non-text or control bytes as hex without throwing", async () => {
    const op: Json = {
      source_account: null,
      body: { manage_data: { data_name: "binary", data_value: "ff00fe01" } },
    };
    const view = await readTransaction(envelope([op], ALICE), context());
    expect(view.operations[0]?.explanation).toEqual({
      kind: "manageData",
      account: { address: ALICE, account: ALICE },
      name: "binary",
      action: "set",
      value: { encoding: "hex", text: "ff00fe01" },
    });
  });
});
