// Tests RPC retry behavior on 429, 502, 503, 504 (readback-core issue #25).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadbackError } from "../../src/index.ts";
import { rpcRequest } from "../../src/rpc.ts";

const URL = "https://rpc.invalid/";

describe("rpcRequest retry on busy server (#25)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  for (const status of [429, 502, 503, 504]) {
    it(`retries once on HTTP ${status} and succeeds`, async () => {
      let calls = 0;
      const fetchMock: typeof globalThis.fetch = async () => {
        calls++;
        if (calls === 1) return new Response("busy", { status });
        return Response.json({ jsonrpc: "2.0", id: 1, result: { ok: true } });
      };

      const promise = rpcRequest({ rpcUrl: URL, fetch: fetchMock }, "getLatestLedger", {});
      await vi.advanceTimersByTimeAsync(250);
      await expect(promise).resolves.toEqual({ ok: true });
      expect(calls).toBe(2);
    });
  }

  it("does not retry on HTTP 400", async () => {
    let calls = 0;
    const fetchMock: typeof globalThis.fetch = async () => {
      calls++;
      return new Response("bad request", { status: 400 });
    };

    await expect(rpcRequest({ rpcUrl: URL, fetch: fetchMock }, "getLatestLedger", {}))
      .rejects.toMatchObject({ code: "rpc_error" });
    expect(calls).toBe(1);
  });

  it("respects Retry-After up to 3 seconds and clamps larger values", async () => {
    let calls = 0;
    const fetchMock: typeof globalThis.fetch = async () => {
      calls++;
      if (calls === 1) return new Response("slow down", { status: 429, headers: { "Retry-After": "10" } });
      return Response.json({ jsonrpc: "2.0", id: 1, result: { sequence: 42 } });
    };

    const promise = rpcRequest({ rpcUrl: URL, fetch: fetchMock }, "getLatestLedger", {});
    await vi.advanceTimersByTimeAsync(2999);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toEqual({ sequence: 42 });
    expect(calls).toBe(2);
  });

  it("cancels immediately with code 'aborted' during the retry wait", async () => {
    let calls = 0;
    const fetchMock: typeof globalThis.fetch = async () => {
      calls++;
      return new Response("busy", { status: 503, headers: { "Retry-After": "3" } });
    };
    const controller = new AbortController();

    const promise = rpcRequest({ rpcUrl: URL, fetch: fetchMock, signal: controller.signal }, "getLatestLedger", {});
    // Attach rejection handler before advancing/aborting to avoid unhandled rejection warning.
    const caught = promise.catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(100);
    expect(calls).toBe(1);
    controller.abort("user cancelled");

    const error = await caught;
    expect(error).toBeInstanceOf(ReadbackError);
    expect((error as ReadbackError).code).toBe("aborted");
    expect(calls).toBe(1);
  });

  it("shares the 15s timeout across both attempts together", async () => {
    let calls = 0;
    const fetchMock: typeof globalThis.fetch = async () => {
      calls++;
      // First call consumes 14.9 seconds before returning 503 with Retry-After: 2s
      await new Promise((resolve) => setTimeout(resolve, 14_900));
      return new Response("busy", { status: 503, headers: { "Retry-After": "2" } });
    };

    const promise = rpcRequest({ rpcUrl: URL, fetch: fetchMock }, "getLatestLedger", {});
    const caught = promise.catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(15_000);

    const error = await caught;
    expect(error).toBeInstanceOf(ReadbackError);
    expect((error as ReadbackError).code).toBe("rpc_error");
    expect(calls).toBe(1);
  });
});
