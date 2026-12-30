/**
 * A strict JSON parser (RFC 8259) that rejects duplicate keys at any depth.
 * `JSON.parse` keeps the last duplicate without a warning, and the SEP does not permit that.
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export class JsonError extends Error {
  readonly code: "invalid_json" | "duplicate_key" | "too_deep";
  readonly path: (string | number)[];

  constructor(code: JsonError["code"], message: string, path: (string | number)[]) {
    super(message);
    this.code = code;
    this.path = path;
  }
}

const MAX_DEPTH = 500;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESCAPES: Record<string, string> = {
  '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t",
};

export function parseStrictJson(text: string): JsonValue {
  let at = 0;
  const path: (string | number)[] = [];

  const fail = (what: string): never => {
    const before = text.slice(0, at);
    const line = before.split("\n").length;
    const column = at - before.lastIndexOf("\n");
    throw new JsonError("invalid_json", `${what} at line ${line}, column ${column}.`, [...path]);
  };
  const space = (): void => {
    while (at < text.length && " \t\n\r".includes(text.charAt(at))) at++;
  };
  const word = <T extends JsonValue>(literal: string, value: T): T => {
    if (!text.startsWith(literal, at)) fail("Unexpected text");
    at += literal.length;
    return value;
  };

  const string = (): string => {
    at++; // the opening quote
    let out = "";
    for (;;) {
      const start = at;
      while (at < text.length && text[at] !== '"' && text[at] !== "\\" && text.charCodeAt(at) >= 0x20) at++;
      out += text.slice(start, at);
      const c = text[at];
      if (c === undefined) fail("A text value has no end");
      if (c === '"') {
        at++;
        return out;
      }
      if (c !== "\\") fail("A control character is not permitted in a text value");
      const kind = text.charAt(at + 1);
      if (kind === "u") {
        const hex = text.slice(at + 2, at + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail("Incorrect \\u escape");
        out += String.fromCharCode(Number.parseInt(hex, 16));
        at += 6;
      } else {
        const escaped = Object.hasOwn(ESCAPES, kind) ? ESCAPES[kind] : undefined;
        if (escaped === undefined) fail("Unknown escape");
        out += escaped;
        at += 2;
      }
    }
  };

  const value = (depth: number): JsonValue => {
    if (depth > MAX_DEPTH) {
      throw new JsonError("too_deep", `The document has more than ${MAX_DEPTH} nested levels.`, []);
    }
    space();
    const c = text[at];
    if (c === '"') return string();
    if (c === "{") return object(depth);
    if (c === "[") return array(depth);
    if (c === "t") return word("true", true);
    if (c === "f") return word("false", false);
    if (c === "n") return word("null", null);
    NUMBER.lastIndex = at;
    const match = NUMBER.exec(text);
    if (!match) return fail(c === undefined ? "The document stops too early" : "Unexpected character");
    at = NUMBER.lastIndex;
    return Number(match[0]);
  };

  const array = (depth: number): JsonValue[] => {
    at++;
    const out: JsonValue[] = [];
    space();
    if (text[at] === "]") {
      at++;
      return out;
    }
    for (;;) {
      path.push(out.length);
      out.push(value(depth + 1));
      path.pop();
      space();
      const c = text[at++];
      if (c === "]") return out;
      if (c !== ",") {
        at--;
        fail('Expected "," or "]"');
      }
    }
  };

  const object = (depth: number): { [key: string]: JsonValue } => {
    at++;
    const out: { [key: string]: JsonValue } = {};
    space();
    if (text[at] === "}") {
      at++;
      return out;
    }
    for (;;) {
      space();
      if (text[at] !== '"') fail("Expected a key in quotes");
      const key = string();
      if (Object.hasOwn(out, key)) {
        throw new JsonError("duplicate_key", `The key ${JSON.stringify(key)} is used two times in one object.`, [...path, key]);
      }
      space();
      if (text[at] !== ":") fail('Expected ":"');
      at++;
      path.push(key);
      const item = value(depth + 1);
      path.pop();
      // defineProperty, because an assignment to "__proto__" would change the prototype.
      Object.defineProperty(out, key, { value: item, enumerable: true, configurable: true, writable: true });
      space();
      const c = text[at++];
      if (c === "}") return out;
      if (c !== ",") {
        at--;
        fail('Expected "," or "}"');
      }
    }
  };

  const result = value(0);
  space();
  if (at < text.length) fail("Unexpected text after the document");
  return result;
}
