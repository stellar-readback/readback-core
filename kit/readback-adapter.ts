import {
  type AuthEntryView, type AuthNodeView, readAuthPreimage, readInvocation, readTransaction,
} from "../src/index.ts";
import {
  type NormalizedAuthEntry, type NormalizedAuthNode, normalizeInvocationView, type ReaderAdapter,
} from "./runner.ts";

function normalizeTree({ invocation, children }: AuthNodeView): NormalizedAuthNode {
  if ("kind" in invocation) throw new Error("Contract creation node is not in the public conformance cases.");
  return {
    node: normalizeInvocationView(invocation),
    children: children.map(normalizeTree),
  };
}

function normalizeEntry(entry: AuthEntryView): NormalizedAuthEntry {
  return {
    credentials: entry.credentials,
    authorizer: entry.authorizer,
    expirationLedger: entry.expirationLedger,
    addressNotSigned: entry.addressNotSigned,
    root: normalizeTree(entry.root),
  };
}

/** Reference conformance adapter for `stellar-readback`. */
export const readbackAdapter: ReaderAdapter = {
  name: "stellar-readback",
  async readTransaction(envelopeXdr, ctx) {
    const view = await readTransaction(envelopeXdr, ctx);
    return {
      supported: true,
      value: view.operations.map((op) => {
        if (!op.invocation) throw new Error(`Operation ${op.index} has no contract invocation.`);
        return {
          invocation: normalizeInvocationView(op.invocation),
          auth: op.auth.map(normalizeEntry),
        };
      }),
    };
  },
  async readInvocation(call, ctx) {
    const view = await readInvocation(call, ctx);
    return { supported: true, value: normalizeInvocationView(view) };
  },
  async readAuthPreimage(preimageXdr, ctx) {
    const view = await readAuthPreimage(preimageXdr, ctx);
    return { supported: true, value: normalizeEntry(view) };
  },
};

export default readbackAdapter;
