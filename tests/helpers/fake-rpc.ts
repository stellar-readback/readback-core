// Replaces fetch with a server in memory, so that no request leaves the process.
import { vi } from "vitest";
import { FakeLedger, type Params } from "./fake-ledger.ts";

export { wasmWithSpec } from "./fake-ledger.ts";
export const RPC_URL = "https://rpc.invalid/";

export class FakeRpc extends FakeLedger {
  install(): this {
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.signal?.aborted) throw init.signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
      const request = new Request(input, init);
      if (new URL(request.url).host !== new URL(RPC_URL).host) throw new Error(`a test must not use the network: ${request.url}`);
      return Response.json(this.reply(await request.json() as { id: unknown; method: string; params: Params }));
    });
    return this;
  }
}
