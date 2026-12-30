// The resolver tests rely on the fake server, so it is checked against the client of the SDK.
import { contract as sdkContract, rpc as sdk, xdr } from "@stellar/stellar-sdk";
import { afterEach, expect, it, vi } from "vitest";
import { APP, contract, fnSpec } from "../helpers/build.ts";
import { FakeRpc, RPC_URL, wasmWithSpec } from "../helpers/fake-rpc.ts";

afterEach(() => { vi.unstubAllGlobals(); });

it("gives a Wasm and its interface to the SDK client", async () => {
  const fake = new FakeRpc().install();
  const wasm = wasmWithSpec([fnSpec("hello", [["to", "address"]])]);
  fake.instance(APP, { wasm: fake.code(wasm) });
  const bytes = await new sdk.Server(RPC_URL).getContractWasmByContractId(APP);
  expect(new Uint8Array(bytes)).toEqual(wasm);
  expect(sdkContract.Spec.fromWasm(bytes).funcs().map((fn) => fn.name.toString())).toEqual(["hello"]);
});

it("gives an instance with an external reference, and its tag", async () => {
  const fake = new FakeRpc().install();
  const owner = contract(60);
  fake.instance(APP, { external_ref: { executable_owner: owner, tag: "v1" } }, 77).tag(owner, "v1", { bytes: "ab".repeat(32) });
  const server = new sdk.Server(RPC_URL);
  const instance = await server.getContractData(APP, xdr.ScVal.scvLedgerKeyContractInstance());
  expect(instance.lastModifiedLedgerSeq).toBe(77);
  expect(JSON.stringify(instance.val.toJson())).toContain("external_ref");
  const tag = await server.getContractData(owner, xdr.ScVal.scvExecutableTag("v1"));
  expect(JSON.stringify(tag.val.toJson())).toContain("ab".repeat(32));
});
