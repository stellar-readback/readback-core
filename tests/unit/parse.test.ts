// SEP section 1 and SPEC section 4 (parseDescriptor)
import { describe, expect, it } from "vitest";
import { parseDescriptor } from "../../src/index.ts";
import { APP_HASH, sha256 } from "../helpers/build.ts";

const FN = '{"intent":"Go","fields":[{"path":["a"],"label":"A"}]}';
const text = (functions = `{"go":${FN}}`, extra = ""): string =>
  `{"version":1,"wasm_hashes":["${APP_HASH}"],"functions":${functions}${extra}}`;

function expectRejected(input: string): void {
  const result = parseDescriptor(input);
  if (result.ok) throw new Error(`expected a rejection of ${input.slice(0, 200)}`);
  expect(result.errors.length).toBeGreaterThan(0);
  for (const issue of result.errors) {
    expect(issue.code).not.toBe("");
    expect(issue.message).not.toBe("");
    expect(Array.isArray(issue.path)).toBe(true);
  }
}

describe("a correct document", () => {
  it("gives the document", () => {
    const result = parseDescriptor(text());
    expect(result).toMatchObject({ ok: true, document: { version: 1, wasm_hashes: [APP_HASH] } });
  });

  it("can have no functions", () => {
    expect(parseDescriptor(text("{}")).ok).toBe(true);
  });

  it("can have unknown top-level keys", () => {
    expect(parseDescriptor(text(undefined, ',"author":"x","nested":{"a":[1,{"b":null}]}')).ok).toBe(true);
  });

  it("can use the same key in different objects", () => {
    expect(parseDescriptor(text(`{"go":${FN},"stop":${FN}}`)).ok).toBe(true);
  });
});

describe("the hash", () => {
  it.each([
    ["compact text", text()],
    ["other whitespace", `\r\n${text()}\n\t `],
    ["text that is not ASCII", text(undefined, ',"note":"é 漢 😀"')],
    ["an escaped form of the same text", text(undefined, ',"note":"\\u00e9"')],
  ])("is the SHA-256 of the exact bytes: %s", (_name, input) => {
    expect(parseDescriptor(input)).toMatchObject({ ok: true, hash: sha256(input) });
  });
});

describe("duplicate keys", () => {
  it.each([
    ["top level", text(undefined, ',"version":1')],
    ["unknown top-level object", text(undefined, ',"x":{"k":1,"k":1}')],
    ["deep in an unknown key", text(undefined, ',"x":[[{"y":{"k":1,"j":2,"k":3}}]]')],
    ["function names", text(`{"go":${FN},"go":${FN}}`)],
    ["function descriptor", text('{"go":{"intent":"Go","intent":"Stop"}}')],
    ["field", text('{"go":{"intent":"Go","fields":[{"path":["a"],"label":"A","label":"B"}]}}')],
    ["token", text('{"go":{"intent":"Go","fields":[{"path":["a"],"label":"A","format":"amount","token":{"self":true,"self":true}}]}}')],
    ["enum values", text('{"go":{"intent":"Go","fields":[{"path":["a"],"label":"A","format":"enum","values":{"1":"X","1":"Y"}}]}}')],
    ["an escaped key", text('{"go":{"intent":"Go","\\u0069ntent":"Stop"}}')],
    ["__proto__", text(undefined, ',"x":{"__proto__":1,"__proto__":2}')],
    ["an empty key", text(undefined, ',"x":{"":1,"":2}')],
  ])("are rejected: %s", (_name, input) => {
    expectRejected(input);
  });
});

describe("an incorrect document is rejected", () => {
  const doc = (version: string, hashes: string, functions = "{}"): string =>
    `{"version":${version},"wasm_hashes":${hashes},"functions":${functions}}`;
  const good = `["${APP_HASH}"]`;

  it.each([
    ["empty text", ""],
    ["text that is not JSON", "hello"],
    ["a cut document", text().slice(0, -1)],
    ["text after the document", `${text()} {}`],
    ["a trailing comma", doc("1", good).replace("}}", "},}")],
    ["an array", "[]"],
    ["null", "null"],
    ["a string", '"x"'],
    ["no version", `{"wasm_hashes":${good},"functions":{}}`],
    ["version 2", doc("2", good)],
    ["version 0", doc("0", good)],
    ["version as text", doc('"1"', good)],
    ["no wasm_hashes", '{"version":1,"functions":{}}'],
    ["empty wasm_hashes", doc("1", "[]")],
    ["wasm_hashes as text", doc("1", `"${APP_HASH}"`)],
    ["an uppercase hash", doc("1", `["${APP_HASH.toUpperCase()}"]`)],
    ["a short hash", doc("1", `["${APP_HASH.slice(1)}"]`)],
    ["a long hash", doc("1", `["${APP_HASH}0"]`)],
    ["a hash with a line end", doc("1", `["${APP_HASH}\\n"]`)],
    ["a hash that is not hex", doc("1", `["${"g".repeat(64)}"]`)],
    ["one bad hash after a good one", doc("1", `["${APP_HASH}","x"]`)],
    ["no functions", `{"version":1,"wasm_hashes":${good}}`],
    ["functions as an array", doc("1", good, "[]")],
    ["functions as null", doc("1", good, "null")],
  ])("%s", (_name, input) => {
    expectRejected(input);
  });
});

describe("a bad function does not reject the document (SEP 4.3)", () => {
  it.each([
    ["an unknown key", '{"intent":"Go","extra":1}'],
    ["no intent", '{"fields":[]}'],
    ["a bad label", '{"intent":"Go","fields":[{"path":["a"],"label":""}]}'],
  ])("%s", (_name, bad) => {
    expect(parseDescriptor(text(`{"good":${FN},"bad":${bad}}`)).ok).toBe(true);
  });
});

describe("hostile documents", () => {
  it("does not change Object.prototype", () => {
    parseDescriptor(text(`{"__proto__":{"intent":"P","polluted":true},"constructor":{"prototype":{"polluted":true}}}`));
    parseDescriptor(`{"__proto__":{"polluted":true},"version":1}`);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("does not take required keys from __proto__", () => {
    expectRejected(`{"__proto__":{"version":1,"wasm_hashes":["${APP_HASH}"],"functions":{}}}`);
  });

  it.each([1_000, 200_000])("gives a result, not an exception, for %d nested arrays", (depth) => {
    const nested = "[".repeat(depth) + "]".repeat(depth);
    expect(typeof parseDescriptor(text(undefined, `,"x":${nested}`)).ok).toBe("boolean");
    expectRejected("[".repeat(depth));
  });
});
