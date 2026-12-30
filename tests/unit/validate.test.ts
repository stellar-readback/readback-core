// SEP 4.3: each rule for a function descriptor
import { describe, expect, it } from "vitest";
import { validateDescriptor } from "../../src/index.ts";
import {
  document, enumSpec, fnSpec, type Json, mapOf, optionOf, structSpec, tupleOf, udt, vecOf,
} from "../helpers/build.ts";
import { parsed } from "../helpers/expect.ts";

const SIMPLE: Json[] = [
  "val", "bool", "void", "error", "u32", "i32", "u64", "i64", "timepoint", "duration", "u128", "i128", "u256", "i256",
  "bytes", "string", "symbol", "address", "muxed_address",
];
const COMPLEX: [string, Json][] = [
  ["bytes_n", { bytes_n: { n: 32 } }], ["vec", vecOf("i128")], ["map", mapOf("symbol", "i128")],
  ["option", optionOf("i128")], ["tuple", tupleOf("i128", "address")], ["order", udt("Order")], ["choice", udt("Choice")],
];

const SPEC = [
  structSpec("Order", [["amount", "i128"], ["asset", "address"], ["expires", optionOf("u64")], ["inner", udt("Pair")]]),
  structSpec("Pair", [["0", "address"], ["1", "i128"]]),
  structSpec("Swapped", [["1", "address"], ["0", "i128"]]),
  enumSpec("Choice"),
  fnSpec("go", [
    ["user", "address"], ["muxed", "muxed_address"], ["amount", "i128"], ["token", "address"], ["flag", "bool"],
    ["code", "u32"], ["list", vecOf("i128")], ["tokens", vecOf("address")], ["chain", vecOf(tupleOf("u32", "address", "i128"))],
    ["order", udt("Order")], ["pair", udt("Pair")], ["swapped", udt("Swapped")], ["choice", udt("Choice")],
    ["maybe", optionOf(udt("Order"))], ["table", mapOf("symbol", "i128")], ["ghost", udt("Missing")],
  ]),
  fnSpec("types", [...SIMPLE.map((t): [string, Json] => [String(t), t]), ...COMPLEX]),
  fnSpec("twice", [["a", "u32"]]),
  fnSpec("twice", [["a", "u32"]]),
  fnSpec("none", []),
];

function isValid(descriptor: Json, name = "go", spec = SPEC): boolean {
  const result = validateDescriptor(parsed(document({ [name]: descriptor })), spec);
  const invalid = Object.hasOwn(result.invalid, name);
  expect(result.valid.includes(name)).toBe(!invalid); // each function is in one of the two results
  if (invalid) expect(result.invalid[name]?.length).toBeGreaterThan(0);
  return !invalid;
}
const go = (...fields: Json[]): Json => ({ intent: "Go", fields });
const at = (path: Json, more: Record<string, Json> = {}): Json => ({ path, label: "X", ...more });
const amount = (token: Json, path: Json = ["amount"]): Json => at(path, { format: "amount", token });

describe("valid function descriptors", () => {
  it.each<[string, Json]>([
    ["intent only", { intent: "Go" }],
    ["no fields in the list", { intent: "Go", fields: [] }],
    ["all printable ASCII", { intent: " !~", fields: [at(["user"])] }],
    ["a top-level input", go(at(["amount"]))],
    ["an index in a vector", go(at(["list", 0]), at(["list", 5000]), at(["list", -1]))],
    ["the largest and smallest index", go(at(["list", 2147483647]), at(["list", -2147483648]))],
    ["first and last index of a tuple", go(at(["chain", -1, 2]), at(["chain", -1, -3]))],
    ["a struct member", go(at(["order", "asset"]))],
    ["a tuple struct inside a struct", go(at(["order", "inner", 1]))],
    ["both ends of a tuple struct", go(at(["pair", 0]), at(["pair", -2]))],
    ["members 1 and 0 in the wrong order: not a tuple struct", go(at(["swapped", "0"]))],
    ["a path that ends at a map, an option or a union", go(at(["table"]), at(["maybe"]), at(["choice"]))],
    ["an option member as the end", go(at(["order", "expires"]))],
    ["auth at a top-level address", { intent: "Go", auth: ["user"] }],
    ["auth in a struct", { intent: "Go", auth: ["order", "asset"] }],
    ["auth in a vector", { intent: "Go", auth: ["tokens", 0] }],
    ["amount with a token path", go(amount({ path: ["token"] }))],
    ["amount with a nested token path", go(amount({ path: ["order", "asset"] }))],
    ["amount with self", go(amount({ self: true }))],
    ["percent with 0 and 38 decimals", go(at(["amount"], { format: "percent", decimals: 0 }), at(["code"], { format: "percent", decimals: 38 }))],
    ["bool", go(at(["flag"], { format: "bool", true: "Yes", false: "No" }))],
    ["enum", go(at(["code"], { format: "enum", values: { "0": "Zero", "5": "Five" } }))],
  ])("%s", (_name, descriptor) => {
    expect(isValid(descriptor)).toBe(true);
  });

  it("a function with no inputs", () => {
    expect(isValid({ intent: "Go" }, "none")).toBe(true);
  });

  it("a negative enum key for a signed type", () => {
    expect(isValid(go(at(["i32"], { format: "enum", values: { "-5": "Down", "5": "Up" } })), "types")).toBe(true);
  });
});

describe("invalid function descriptors", () => {
  it.each<[string, Json]>([
    // intent and labels
    ["no intent", { fields: [] }],
    ["empty intent", { intent: "" }],
    ["intent is not text", { intent: 5 }],
    ["intent with an accent", { intent: "Envoyé" }],
    ["intent with a line end", { intent: "Go\nTo: you" }],
    ["intent with a trailing line end", { intent: "Go\n" }],
    ["intent with a right-to-left override", { intent: "Go\u202e" }],
    ["intent with DEL", { intent: "Go\u007f" }],
    ["empty label", go({ path: ["amount"], label: "" })],
    ["no label", go({ path: ["amount"] })],
    ["label with a control character", go({ path: ["amount"], label: "A\u001b[2J" })],
    ["label is not text", go({ path: ["amount"], label: { a: 1 } })],
    // unknown keys
    ["unknown key in the function", { intent: "Go", note: "x" }],
    ["unknown key in a field", go(at(["amount"], { visible: false }))],
    ["unknown key in token", go(amount({ self: true, name: "USDC" }))],
    ["fields is not an array", { intent: "Go", fields: {} }],
    ["fields is null", { intent: "Go", fields: null }],
    ["a field is not an object", go("amount")],
    ["a field is null", go(null)],
    // paths
    ["no path", go({ label: "X" })],
    ["path as text", go(at("amount"))],
    ["empty path", go(at([]))],
    ["path starts with an index", go(at([0]))],
    ["unknown input", go(at(["nothing"]))],
    ["input from Object.prototype", go(at(["constructor"]))],
    ["member from Object.prototype", go(at(["order", "constructor"]))],
    ["path element is null", go(at(["list", null]))],
    ["path element is a boolean", go(at(["list", true]))],
    ["path element is an array", go(at(["list", [0]]))],
    ["index is a fraction", go(at(["list", 0.5]))],
    ["index above 32 bits", go(at(["list", 2147483648]))],
    ["index below 32 bits", go(at(["list", -2147483649]))],
    ["index as text in a vector", go(at(["list", "0"]))],
    ["index into a simple type", go(at(["amount", 0]))],
    ["index into a struct", go(at(["order", 0]))],
    ["index past the end of a tuple", go(at(["chain", 0, 3]))],
    ["index before the start of a tuple", go(at(["chain", 0, -4]))],
    ["index past the end of a tuple struct", go(at(["pair", 2]))],
    ["index before the start of a tuple struct", go(at(["pair", -3]))],
    ["member name in a tuple struct", go(at(["pair", "0"]))],
    ["index into a struct with members 1 and 0", go(at(["swapped", 0]))],
    ["unknown member", go(at(["order", "price"]))],
    ["member of a type that is not in the interface", go(at(["ghost", "a"]))],
    ["step into a map", go(at(["table", "a"]))],
    ["step into an option", go(at(["maybe", "amount"]))],
    ["step into an option member", go(at(["order", "expires", 0]))],
    ["step into an enum type", go(at(["choice", "One"]))],
    ["two fields with one path", go(at(["list", 0]), { path: ["list", 0], label: "Y" })],
    // auth
    ["empty auth", { intent: "Go", auth: [] }],
    ["auth as text", { intent: "Go", auth: "user" }],
    ["auth at an unknown input", { intent: "Go", auth: ["nobody"] }],
    ["auth at an amount", { intent: "Go", auth: ["amount"] }],
    ["auth at a muxed address", { intent: "Go", auth: ["muxed"] }],
    // formats and their keys
    ["unknown format", go(at(["amount"], { format: "money" }))],
    ["format from Object.prototype", go(at(["amount"], { format: "constructor" }))],
    ["format is null", go(at(["amount"], { format: null }))],
    ["amount with no token", go(at(["amount"], { format: "amount" }))],
    ["token with no format", go(at(["amount"], { token: { self: true } }))],
    ["token with another format", go(at(["amount"], { format: "percent", decimals: 2, token: { self: true } }))],
    ["empty token", go(amount({}))],
    ["token with both shapes", go(amount({ self: true, path: ["token"] }))],
    ["token self is false", go(amount({ self: false }))],
    ["token is text", go(amount("self"))],
    ["token path at an unknown input", go(amount({ path: ["nothing"] }))],
    ["token path at a muxed address", go(amount({ path: ["muxed"] }))],
    ["token path at an amount", go(amount({ path: ["code"] }))],
    ["percent with no decimals", go(at(["amount"], { format: "percent" }))],
    ["percent with 39 decimals", go(at(["amount"], { format: "percent", decimals: 39 }))],
    ["percent with negative decimals", go(at(["amount"], { format: "percent", decimals: -1 }))],
    ["percent with a fraction", go(at(["amount"], { format: "percent", decimals: 1.5 }))],
    ["percent decimals as text", go(at(["amount"], { format: "percent", decimals: "2" }))],
    ["decimals with no format", go(at(["amount"], { decimals: 2 }))],
    ["bool with no text", go(at(["flag"], { format: "bool" }))],
    ["bool with one text", go(at(["flag"], { format: "bool", true: "Yes" }))],
    ["bool with empty text", go(at(["flag"], { format: "bool", true: "Yes", false: "" }))],
    ["bool text that is not ASCII", go(at(["flag"], { format: "bool", true: "Sí", false: "No" }))],
    ["bool text with no format", go(at(["flag"], { true: "Yes", false: "No" }))],
    ["enum with no values", go(at(["code"], { format: "enum" }))],
    ["enum with empty values", go(at(["code"], { format: "enum", values: {} }))],
    ["enum values as an array", go(at(["code"], { format: "enum", values: ["Zero"] }))],
    ["enum phrase is empty", go(at(["code"], { format: "enum", values: { "1": "" } }))],
    ["enum phrase is not ASCII", go(at(["code"], { format: "enum", values: { "1": "Prêt" } }))],
    ["enum phrase is not text", go(at(["code"], { format: "enum", values: { "1": 1 } }))],
    ["values with no format", go(at(["code"], { values: { "1": "One" } }))],
    ...["05", "+5", "-0", "00", "", " 5", "5 ", "5.0", "5e0", "0x5", "-", "five", "--5", "-05", "5\n"].map(
      (key): [string, Json] => [`enum key ${JSON.stringify(key)}`, go(at(["code"], { format: "enum", values: { [key]: "Five" } }))],
    ),
  ])("%s", (_name, descriptor) => {
    expect(isValid(descriptor)).toBe(false);
  });
});

describe("the type that each format accepts (SEP 3.1 to 3.6)", () => {
  const integers = ["i128", "u128", "i64", "u64", "i32", "u32"];
  it.each<[string, Record<string, Json>, string[]]>([
    ["amount", { token: { self: true } }, integers],
    ["timestamp", {}, ["u64", "timepoint"]],
    ["duration", {}, ["u32", "u64", "duration"]],
    ["percent", { decimals: 2 }, integers],
    ["bool", { true: "Yes", false: "No" }, ["bool"]],
    ["enum", { values: { "1": "One" } }, ["u32", "i32", "u64", "i64"]],
  ])("%s", (format, keys, accepted) => {
    const names = [...SIMPLE.map(String), ...COMPLEX.map(([name]) => name)];
    const result = names.filter((name) => isValid(go(at([name], { format, ...keys })), "types"));
    expect(result.sort()).toEqual([...accepted].sort());
  });
});

describe("the contract interface", () => {
  it("a function that the interface does not have is invalid", () => {
    expect(isValid({ intent: "Go" }, "absent")).toBe(false);
  });

  it("two functions with one name make the descriptor invalid", () => {
    expect(isValid({ intent: "Go" }, "twice")).toBe(false);
  });

  it("an empty interface makes every function invalid", () => {
    expect(isValid({ intent: "Go" }, "go", [])).toBe(false);
  });

  it.each(["constructor", "toString", "hasOwnProperty"])("%s is not found by accident", (name) => {
    expect(isValid({ intent: "Go" }, name)).toBe(false);
  });

  it("one bad function does not change the other functions", () => {
    const result = validateDescriptor(parsed(document({ go: { intent: "Go" }, none: { intent: "" }, twice: { intent: "X" } })), SPEC);
    expect(result.valid).toEqual(["go"]);
    expect(Object.keys(result.invalid).sort()).toEqual(["none", "twice"]);
  });

  it("an own __proto__ key is an unknown key", () => {
    const text = document({ go: { intent: "Go", fields: [{ path: ["amount"], label: "X" }] } })
      .replace('"label"', '"__proto__":{"format":"amount"},"label"');
    const result = validateDescriptor(parsed(text), SPEC);
    expect(result.valid).toEqual([]);
  });

  it("a function named __proto__ is reported as invalid", () => {
    const text = document({ go: { intent: "Go" } }).replace('"go"', '"__proto__"');
    const result = validateDescriptor(parsed(text), SPEC);
    expect(result.valid).toEqual([]);
    expect(Object.hasOwn(result.invalid, "__proto__")).toBe(true);
  });
});
