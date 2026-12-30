import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import type * as xdr from "@stellar/stellar-sdk/xdr";
import { JsonError, type JsonValue, parseStrictJson } from "./json.ts";
import { indexSpec, type Input, isIndex, type SpecIndex, stepInto } from "./spec.ts";
import type {
  DescriptorDocument, FormatName, Issue, ParseResult, PathStep,
} from "./types.ts";

type JsonObject = { [key: string]: JsonValue };
type IssuePath = (string | number)[];

const isObject = (v: unknown): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o: object, key: string): unknown =>
  Object.hasOwn(o, key) ? (o as Record<string, unknown>)[key] : undefined;
const isPhrase = (v: unknown): v is string => typeof v === "string" && /^[\x20-\x7e]+$/.test(v);

const HASH = /^[0-9a-f]{64}$/;
const isHash = (v: unknown): boolean => typeof v === "string" && HASH.test(v);

/** Reads a label file. The result says if the document is correct, not if each function is correct. */
export function parseDescriptor(text: string): ParseResult {
  let value: JsonValue;
  try {
    value = parseStrictJson(text);
  } catch (error) {
    if (error instanceof JsonError) {
      return { ok: false, errors: [{ code: error.code, message: error.message, path: error.path }] };
    }
    throw error;
  }
  if (!isObject(value)) {
    return { ok: false, errors: [{ code: "not_an_object", message: "A label file must be a JSON object.", path: [] }] };
  }
  const errors: Issue[] = [];
  const version = own(value, "version");
  if (version === undefined) {
    errors.push({ code: "missing_key", message: 'The key "version" is missing.', path: ["version"] });
  } else if (version !== 1) {
    errors.push({ code: "unknown_version", message: 'The "version" must be the number 1.', path: ["version"] });
  }
  const hashes = own(value, "wasm_hashes");
  if (hashes === undefined) {
    errors.push({ code: "missing_key", message: 'The key "wasm_hashes" is missing.', path: ["wasm_hashes"] });
  } else if (!Array.isArray(hashes) || hashes.length === 0) {
    errors.push({ code: "bad_wasm_hashes", message: '"wasm_hashes" must be a list with one hash or more.', path: ["wasm_hashes"] });
  } else {
    hashes.forEach((hash, i) => {
      if (!isHash(hash)) {
        errors.push({ code: "bad_wasm_hash", message: "A Wasm hash must have exactly 64 lowercase hex characters.", path: ["wasm_hashes", i] });
      }
    });
  }
  const functions = own(value, "functions");
  if (functions === undefined) {
    errors.push({ code: "missing_key", message: 'The key "functions" is missing.', path: ["functions"] });
  } else if (!isObject(functions)) {
    errors.push({ code: "bad_functions", message: '"functions" must be an object.', path: ["functions"] });
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, document: value as unknown as DescriptorDocument, hash: bytesToHex(sha256(utf8ToBytes(text))) };
}

/** A path that resolves against the contract interface, with the type at its end. */
export interface CompiledPath {
  steps: PathStep[];
  /** Null only when there is no interface to check against. */
  end: xdr.ScSpecTypeDef | null;
}
export interface CompiledField {
  path: CompiledPath;
  label: string;
  format: FormatName | null;
  /** For `amount`: "self", or the path to the token address. */
  token: "self" | CompiledPath | null;
  decimals: number;
  whenTrue: string;
  whenFalse: string;
  values: Map<string, string>;
}
export interface CompiledFunction {
  intent: string;
  auth: CompiledPath | null;
  fields: CompiledField[];
  inputs: Input[];
}

type SpecType = xdr.ScSpecTypeDefVariantName;
const INTEGERS: SpecType[] = [
  "scSpecTypeI128", "scSpecTypeU128", "scSpecTypeI64", "scSpecTypeU64", "scSpecTypeI32", "scSpecTypeU32",
];
const ACCEPTED = new Map<string, SpecType[]>([
  ["amount", INTEGERS],
  ["timestamp", ["scSpecTypeU64", "scSpecTypeTimepoint"]],
  ["duration", ["scSpecTypeU32", "scSpecTypeU64", "scSpecTypeDuration"]],
  ["percent", INTEGERS],
  ["bool", ["scSpecTypeBool"]],
  ["enum", ["scSpecTypeU32", "scSpecTypeI32", "scSpecTypeU64", "scSpecTypeI64"]],
]);

/** The keys that one format needs, and that no other format can have. */
const FORMAT_KEYS: [key: string, format: string][] = [
  ["token", "amount"], ["decimals", "percent"], ["true", "bool"], ["false", "bool"], ["values", "enum"],
];
const FUNCTION_KEYS = new Set(["intent", "auth", "fields"]);
const FIELD_KEYS = new Set(["path", "label", "format", "token", "decimals", "true", "false", "values"]);
const ENUM_KEY = /^(?:0|-?[1-9][0-9]*)$/;
const PHRASE_RULE = "must be text with one character or more, and only printable ASCII characters";

/**
 * Checks one function descriptor against the inputs of its function (SEP 4.3).
 * With `null` for the interface, it checks only the rules that need no interface.
 */
export function compileFunction(
  descriptor: unknown, inputs: Input[], spec: SpecIndex | null,
): { ok: true; compiled: CompiledFunction } | { ok: false; issues: Issue[] } {
  const issues: Issue[] = [];
  const report = (code: string, message: string, path: IssuePath): null => {
    issues.push({ code, message, path });
    return null;
  };

  const compilePath = (value: unknown, where: IssuePath): CompiledPath | null => {
    if (!Array.isArray(value) || value.length === 0) {
      return report("bad_path", "A path must be a list that starts with the name of an input.", where);
    }
    const [first, ...rest] = value as unknown[];
    if (!spec) {
      const wrong = value.findIndex((step, i) => typeof step !== "string" && (i === 0 || !isIndex(step)));
      if (wrong >= 0) return report("bad_path", "A step must be a name or a whole number of 32 bits, and the first step must be a name.", [...where, wrong]);
      return { steps: value as PathStep[], end: null };
    }
    const input = typeof first === "string" ? inputs.find((i) => i.name === first) : undefined;
    if (!input) return report("unknown_input", `The function has no input named ${JSON.stringify(first)}.`, [...where, 0]);
    let end = input.type;
    for (const [i, step] of rest.entries()) {
      const next = stepInto(spec, end, step);
      if (!next.ok) return report("bad_path", next.message, [...where, i + 1]);
      end = next.type;
    }
    return { steps: value as PathStep[], end };
  };

  const compileToken = (value: unknown, where: IssuePath): CompiledField["token"] => {
    const keys = isObject(value) ? Object.keys(value) : [];
    if (keys.length === 1 && own(value as object, "self") === true) return "self";
    if (keys.length === 1 && keys[0] === "path") {
      const path = compilePath(own(value as object, "path"), [...where, "path"]);
      if (path?.end && path.end.type !== "scSpecTypeAddress") {
        return report("bad_token", "The token path must end at an address.", [...where, "path"]);
      }
      return path;
    }
    return report("bad_token", '"token" must be { "self": true } or { "path": [...] }.', where);
  };

  const compileField = (field: unknown, where: IssuePath): CompiledField | null => {
    if (!isObject(field)) return report("bad_field", "A field must be an object.", where);
    for (const key of Object.keys(field)) {
      if (!FIELD_KEYS.has(key)) report("unknown_key", `The key ${JSON.stringify(key)} is not known.`, [...where, key]);
    }
    const path = Object.hasOwn(field, "path")
      ? compilePath(own(field, "path"), [...where, "path"])
      : report("missing_key", 'The key "path" is missing.', [...where, "path"]);
    const label = own(field, "label");
    if (!isPhrase(label)) report("bad_label", `"label" ${PHRASE_RULE}.`, [...where, "label"]);

    const hasFormat = Object.hasOwn(field, "format");
    const format = own(field, "format");
    const accepted = typeof format === "string" ? ACCEPTED.get(format) : undefined;
    if (hasFormat && !accepted) report("unknown_format", `The format ${JSON.stringify(format)} is not known.`, [...where, "format"]);
    if (path?.end && accepted && !accepted.includes(path.end.type)) {
      report("format_type_mismatch", `The format "${String(format)}" does not accept the type at this path.`, [...where, "format"]);
    }
    for (const [key, owner] of FORMAT_KEYS) {
      const present = Object.hasOwn(field, key);
      if (present && format !== owner) report("unexpected_key", `The key "${key}" is only for the format "${owner}".`, [...where, key]);
      if (!present && format === owner) report("missing_key", `The format "${owner}" needs the key "${key}".`, [...where, key]);
    }

    let token: CompiledField["token"] = null;
    if (format === "amount" && Object.hasOwn(field, "token")) token = compileToken(own(field, "token"), [...where, "token"]);
    const decimals = own(field, "decimals");
    if (format === "percent" && decimals !== undefined
      && !(typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 38)) {
      report("bad_decimals", '"decimals" must be a whole number from 0 to 38.', [...where, "decimals"]);
    }
    if (format === "bool") {
      for (const key of ["true", "false"]) {
        if (Object.hasOwn(field, key) && !isPhrase(own(field, key))) report("bad_phrase", `"${key}" ${PHRASE_RULE}.`, [...where, key]);
      }
    }
    const phrases = new Map<string, string>();
    if (format === "enum" && Object.hasOwn(field, "values")) {
      const values = own(field, "values");
      if (!isObject(values) || Object.keys(values).length === 0) {
        report("bad_values", '"values" must be an object with one entry or more.', [...where, "values"]);
      } else {
        for (const [key, phrase] of Object.entries(values)) {
          if (!ENUM_KEY.test(key)) {
            report("bad_enum_key", `${JSON.stringify(key)} is not the shortest decimal form of a whole number.`, [...where, "values", key]);
          }
          if (isPhrase(phrase)) phrases.set(key, phrase);
          else report("bad_phrase", `The text for ${JSON.stringify(key)} ${PHRASE_RULE}.`, [...where, "values", key]);
        }
      }
    }
    if (!path || !isPhrase(label)) return null;
    return {
      path, label, token,
      format: accepted ? (format as FormatName) : null,
      decimals: typeof decimals === "number" ? decimals : 0,
      whenTrue: String(own(field, "true")),
      whenFalse: String(own(field, "false")),
      values: phrases,
    };
  };

  if (!isObject(descriptor)) {
    return { ok: false, issues: [{ code: "bad_function", message: "A function descriptor must be an object.", path: [] }] };
  }
  for (const key of Object.keys(descriptor)) {
    if (!FUNCTION_KEYS.has(key)) report("unknown_key", `The key ${JSON.stringify(key)} is not known.`, [key]);
  }
  const intent = own(descriptor, "intent");
  if (!isPhrase(intent)) report("bad_intent", `"intent" ${PHRASE_RULE}.`, ["intent"]);

  let auth: CompiledPath | null = null;
  if (Object.hasOwn(descriptor, "auth")) {
    auth = compilePath(own(descriptor, "auth"), ["auth"]);
    if (auth?.end && auth.end.type !== "scSpecTypeAddress") report("bad_auth", 'The "auth" path must end at an address.', ["auth"]);
  }

  const fields: CompiledField[] = [];
  if (Object.hasOwn(descriptor, "fields")) {
    const list = own(descriptor, "fields");
    if (!Array.isArray(list)) {
      report("bad_fields", '"fields" must be a list.', ["fields"]);
    } else {
      const seen = new Set<string>();
      list.forEach((item, i) => {
        const field = compileField(item, ["fields", i]);
        if (!field) return;
        const key = JSON.stringify(field.path.steps);
        if (seen.has(key)) report("duplicate_path", "Two fields have the same path.", ["fields", i, "path"]);
        seen.add(key);
        fields.push(field);
      });
    }
  }
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, compiled: { intent: intent as string, auth, fields, inputs } };
}

/** Finds the function in the interface, then checks the descriptor against it. */
export function compileNamedFunction(
  document: DescriptorDocument, name: string, spec: SpecIndex,
): ReturnType<typeof compileFunction> {
  const found = spec.functions.get(name) ?? [];
  const inputs = found[0];
  if (!inputs) {
    return { ok: false, issues: [{ code: "unknown_function", message: `The contract has no function named ${JSON.stringify(name)}.`, path: [] }] };
  }
  if (found.length > 1) {
    return { ok: false, issues: [{ code: "duplicate_function", message: `The contract interface has more than one function named ${JSON.stringify(name)}.`, path: [] }] };
  }
  if (new Set(inputs.map((i) => i.name)).size !== inputs.length) {
    return { ok: false, issues: [{ code: "duplicate_input", message: "The contract interface has two inputs with the same name.", path: [] }] };
  }
  return compileFunction(own(document.functions, name), inputs, spec);
}

/** Checks each function of a label file against the interface of the contract. */
export function validateDescriptor(
  document: DescriptorDocument, spec: xdr.ScSpecEntry[],
): { valid: string[]; invalid: Record<string, Issue[]> } {
  const index = indexSpec(spec);
  return sortFunctions(document, (name) => compileNamedFunction(document, name, index));
}

/**
 * Checks the rules that need no contract interface: keys, text, formats and the form of each path.
 * This is not enough to use a label file. `validateDescriptor` does the full check.
 */
export function validateStructure(document: DescriptorDocument): { valid: string[]; invalid: Record<string, Issue[]> } {
  return sortFunctions(document, (name) => compileFunction(own(document.functions, name), [], null));
}

function sortFunctions(
  document: DescriptorDocument, check: (name: string) => ReturnType<typeof compileFunction>,
): { valid: string[]; invalid: Record<string, Issue[]> } {
  const valid: string[] = [];
  const invalid: Record<string, Issue[]> = {};
  for (const name of Object.keys(document.functions)) {
    const result = check(name);
    if (result.ok) valid.push(name);
    else Object.defineProperty(invalid, name, { value: result.issues, enumerable: true, configurable: true, writable: true });
  }
  return { valid, invalid };
}
