import { expect } from "vitest";
import type { AuthNodeView, DescriptorDocument, InvocationView, ReasonCode } from "../../src/index.ts";
import { parseDescriptor } from "../../src/index.ts";

export const asText = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? String(item) : item));

export function described(view: InvocationView | undefined): Extract<InvocationView, { described: true }> {
  if (!view?.described) throw new Error(`expected a described call, got ${asText(view)}`);
  return view;
}

/** Checks the raw fallback. `secrets` are the intent and labels that must not appear. */
export function expectRaw(view: InvocationView | undefined, reason: ReasonCode, secrets: string[] = []): void {
  if (!view || view.described) throw new Error(`expected a raw call (${reason}), got ${asText(view)}`);
  expect(view.reason).toBe(reason);
  expect(view.reasonText.trim()).not.toBe("");
  expectNoLeak(view, secrets);
}

export function expectNoLeak(view: unknown, secrets: string[]): void {
  const text = asText(view);
  for (const secret of secrets) expect(text).not.toContain(JSON.stringify(secret).slice(1, -1));
  expect(text).not.toContain('"intent"');
  expect(text).not.toContain('"fields"');
}

export function invocationOf(node: AuthNodeView | undefined): InvocationView {
  if (!node || "kind" in node.invocation) throw new Error(`expected a contract call, got ${asText(node)}`);
  return node.invocation;
}

export function parsed(text: string): DescriptorDocument {
  const result = parseDescriptor(text);
  if (!result.ok) throw new Error(`the document must parse: ${asText(result.errors)}`);
  return result.document;
}

/** Bad input must give a ReadbackError with a code, not a decoder error. */
export async function expectReadbackError(promise: Promise<unknown>): Promise<Error & { code: string }> {
  const error: unknown = await promise.then(
    (value) => { throw new Error(`expected a ReadbackError, got ${asText(value)}`); },
    (reason: unknown) => reason,
  );
  expect(error).toMatchObject({ name: "ReadbackError", code: expect.stringMatching(/./) as string });
  expect((error as Error).message.trim()).not.toBe("");
  return error as Error & { code: string };
}
