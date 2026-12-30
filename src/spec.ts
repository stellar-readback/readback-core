import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import * as xdr from "@stellar/stellar-sdk/xdr";

export interface Input {
  name: string;
  type: xdr.ScSpecTypeDef;
}

export interface SpecIndex {
  /** Every function entry with a name. A correct interface has one entry for each name. */
  functions: Map<string, Input[][]>;
  /** Null when two structs have the same name, because the name is then not clear. */
  structs: Map<string, Input[] | null>;
}

export function indexSpec(entries: xdr.ScSpecEntry[]): SpecIndex {
  const functions: SpecIndex["functions"] = new Map();
  const structs: SpecIndex["structs"] = new Map();
  const members = (list: { name: xdr.XdrString; type: xdr.ScSpecTypeDef }[]): Input[] =>
    list.map((m) => ({ name: m.name.toJson(), type: m.type }));
  for (const entry of entries) {
    if (entry.type === "scSpecEntryFunctionV0") {
      const name = entry.functionV0.name.toJson();
      functions.set(name, [...(functions.get(name) ?? []), members(entry.functionV0.inputs)]);
    } else if (entry.type === "scSpecEntryUdtStructV0") {
      const name = entry.udtStructV0.name.toJson();
      structs.set(name, structs.has(name) ? null : members(entry.udtStructV0.fields));
    }
  }
  return { functions, structs };
}

/** How a path step reads a value. */
export type Step =
  | { how: "element"; index: number }
  | { how: "position"; index: number; arity: number }
  | { how: "member"; name: string; optional: boolean };

export type StepResult = { ok: true; type: xdr.ScSpecTypeDef; step: Step } | { ok: false; message: string };

/** True for a path step that is a signed 32-bit integer. */
export const isIndex = (step: unknown): step is number =>
  typeof step === "number" && Number.isInteger(step) && step >= -2147483648 && step <= 2147483647;

const isTupleStruct = (members: Input[]): boolean =>
  members.length > 0 && members.every((m, i) => m.name === String(i));

/** One step of a path, from the type `from` (SEP 2.1). */
export function stepInto(spec: SpecIndex, from: xdr.ScSpecTypeDef, step: unknown): StepResult {
  const no = (message: string): StepResult => ({ ok: false, message });
  const at = (types: xdr.ScSpecTypeDef[]): StepResult => {
    if (!isIndex(step)) return no("This step must be a whole number of 32 bits, because the value is a list.");
    const index = step < 0 ? types.length + step : step;
    const type = types[index];
    if (index < 0 || !type) return no(`The index ${step} is outside the ${types.length} elements.`);
    return { ok: true, type, step: { how: "position", index, arity: types.length } };
  };
  switch (from.type) {
    case "scSpecTypeVec":
      if (!isIndex(step)) return no("This step must be a whole number of 32 bits, because the value is a list.");
      return { ok: true, type: from.vec.elementType, step: { how: "element", index: step } };
    case "scSpecTypeTuple":
      return at(from.tuple.valueTypes);
    case "scSpecTypeUdt": {
      const name = from.udt.name.toJson();
      const members = spec.structs.get(name);
      if (!members) return no(`A path cannot go into the type ${JSON.stringify(name)}.`);
      if (isTupleStruct(members)) return at(members.map((m) => m.type));
      if (typeof step !== "string") return no("This step must be the name of a member.");
      const found = members.filter((m) => m.name === step);
      const member = found[0];
      if (!member || found.length > 1) return no(`The type ${JSON.stringify(name)} has no single member ${JSON.stringify(step)}.`);
      return { ok: true, type: member.type, step: { how: "member", name: step, optional: member.type.type === "scSpecTypeOption" } };
    }
    default:
      return no("A path cannot go into a value of this type.");
  }
}

const SPEC_SECTION = "contractspecv0";

/** The `contractspecv0` interface of a contract Wasm file, or null when it is missing or not readable. */
export function specFromWasm(wasm: Uint8Array): xdr.ScSpecEntry[] | null {
  try {
    const section = customSection(wasm, SPEC_SECTION);
    return section === null ? null : xdr.decodeStream(xdr.ScSpecEntry, section) as xdr.ScSpecEntry[];
  } catch {
    return null;
  }
}

/** The SHA-256 of a Wasm file, in lowercase hex. A label file uses this hash. */
export function wasmHash(wasm: Uint8Array): string {
  return bytesToHex(sha256(wasm));
}

function customSection(wasm: Uint8Array, wanted: string): Uint8Array | null {
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  if (!header.every((b, i) => wasm[i] === b)) throw new Error("not a Wasm file");
  let at = 8;
  const size = (): number => {
    let result = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const byte = wasm[at++];
      if (byte === undefined) throw new Error("the Wasm file is cut");
      result += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return result;
    }
    throw new Error("incorrect size in the Wasm file");
  };
  let found: Uint8Array | null = null;
  while (at < wasm.length) {
    const id = wasm[at++];
    const end = size() + at;
    if (end > wasm.length) throw new Error("the Wasm file is cut");
    if (id === 0) {
      const nameEnd = size() + at;
      if (nameEnd > end) throw new Error("incorrect section name");
      if (new TextDecoder().decode(wasm.subarray(at, nameEnd)) === wanted) {
        if (found) throw new Error("more than one interface section");
        found = wasm.subarray(nameEnd, end);
      }
    }
    at = end;
  }
  return found;
}
