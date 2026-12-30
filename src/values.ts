import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { CompiledPath } from "./descriptor.ts";
import { type Input, type SpecIndex, stepInto } from "./spec.ts";

/** The integer in a value, or null when the value is not an integer. */
export function integerOf(value: xdr.ScVal): bigint | null {
  switch (value.type) {
    case "scvU32": return BigInt(value.u32);
    case "scvI32": return BigInt(value.i32);
    case "scvU64": return value.u64;
    case "scvI64": return value.i64;
    case "scvTimepoint": return value.timepoint;
    case "scvDuration": return value.duration;
    case "scvU128": return (value.u128.hi << 64n) | value.u128.lo;
    case "scvI128": return (value.i128.hi << 64n) | value.i128.lo;
    default: return null;
  }
}

/**
 * Raw form of a value (SEP 3.0). Addresses are strkeys and integers are decimal.
 * Other values use the XDR-JSON form of SEP-51, which escapes control characters. A value with
 * too many levels for that form is shown as base64 XDR, so that the full value is always available.
 */
export function rawValue(value: xdr.ScVal): string {
  const integer = integerOf(value);
  if (integer !== null) return integer.toString();
  switch (value.type) {
    case "scvAddress": return String(value.address.toJson());
    case "scvBool": return String(value.b);
    case "scvSymbol": return value.sym.toJson();
    default:
      try {
        return JSON.stringify(value.toJson());
      } catch (error) {
        if (error instanceof RangeError) return `XDR ${value.toXdr("base64")}`;
        throw error;
      }
  }
}

export type Walk =
  | { found: "value"; value: xdr.ScVal | null } // null: an empty option member that the struct leaves out
  | { found: "outside" } // an index outside a vector
  | { found: "mismatch" };

/** Follows a path through the argument values (SEP 4.4, rules 2 and 3). */
export function follow(path: CompiledPath, inputs: Input[], args: xdr.ScVal[], spec: SpecIndex): Walk {
  const position = inputs.findIndex((i) => i.name === path.steps[0]);
  let type = inputs[position]?.type;
  let value: xdr.ScVal | undefined | null = args[position];
  for (const pathStep of path.steps.slice(1)) {
    if (!type || !value) return { found: "mismatch" };
    const next = stepInto(spec, type, pathStep);
    if (!next.ok) return { found: "mismatch" };
    const { step } = next;
    if (step.how === "member") {
      if (value.type !== "scvMap" || value.map === null) return { found: "mismatch" };
      const entries: xdr.ScMapEntry[] = value.map.filter((e) => e.key.type === "scvSymbol" && e.key.sym.toJson() === step.name);
      if (entries.length > 1 || (entries.length === 0 && !step.optional)) return { found: "mismatch" };
      value = entries[0]?.val ?? null;
    } else {
      if (value.type !== "scvVec" || value.vec === null) return { found: "mismatch" };
      const list: xdr.ScVal[] = value.vec;
      if (step.how === "position" && list.length !== step.arity) return { found: "mismatch" };
      const index = step.index < 0 ? list.length + step.index : step.index;
      const item = list[index];
      if (index < 0 || item === undefined) return { found: "outside" };
      value = item;
    }
    type = next.type;
  }
  return value === undefined ? { found: "mismatch" } : { found: "value", value };
}

/**
 * Counts the list items that no path goes into. Without this count, a call could hide an
 * important item behind the items that a label file shows.
 */
export function unshownItems(paths: CompiledPath[], inputs: Input[], args: xdr.ScVal[], spec: SpecIndex): number {
  const lists = new Map<string, { size: number; reached: Set<number> }>();
  for (const { steps } of paths) {
    const position = inputs.findIndex((i) => i.name === steps[0]);
    let type = inputs[position]?.type;
    let value: xdr.ScVal | undefined = args[position];
    const place: (string | number)[] = [position];
    for (const pathStep of steps.slice(1)) {
      const next = type && stepInto(spec, type, pathStep);
      if (!value || !next?.ok) break;
      if (next.step.how === "member") {
        const { name } = next.step;
        value = value.type === "scvMap" ? value.map?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toJson() === name)?.val : undefined;
        place.push(name);
      } else {
        if (value.type !== "scvVec" || value.vec === null) break;
        const list: xdr.ScVal[] = value.vec;
        const index = next.step.index < 0 ? list.length + next.step.index : next.step.index;
        if (next.step.how === "element") {
          const key = JSON.stringify(place);
          const seen = lists.get(key) ?? { size: list.length, reached: new Set<number>() };
          if (list[index] !== undefined) seen.reached.add(index);
          lists.set(key, seen);
        }
        value = list[index];
        place.push(index);
      }
      type = next.type;
    }
  }
  return [...lists.values()].reduce((sum, { size, reached }) => sum + size - reached.size, 0);
}

const SCALARS = new Map<xdr.ScSpecTypeDefVariantName, xdr.ScValVariantName>([
  ["scSpecTypeU32", "scvU32"], ["scSpecTypeI32", "scvI32"], ["scSpecTypeU64", "scvU64"], ["scSpecTypeI64", "scvI64"],
  ["scSpecTypeU128", "scvU128"], ["scSpecTypeI128", "scvI128"], ["scSpecTypeTimepoint", "scvTimepoint"],
  ["scSpecTypeDuration", "scvDuration"], ["scSpecTypeBool", "scvBool"],
]);

const PLAIN: xdr.ScAddressVariantName[] = ["scAddressTypeAccount", "scAddressTypeContract"];
const WITH_MUXED: xdr.ScAddressVariantName[] = [...PLAIN, "scAddressTypeMuxedAccount", "scAddressTypeMuxedContract"];

const isAddress = (value: xdr.ScVal | null, kinds: xdr.ScAddressVariantName[]): boolean =>
  value?.type === "scvAddress" && kinds.includes(value.address.type);

/** The table of SEP 4.4: true when the value has the form that its type needs. */
export function hasForm(type: xdr.ScSpecTypeDef | null, value: xdr.ScVal | null): boolean {
  if (!type) return false;
  if (type.type === "scSpecTypeAddress") return isAddress(value, PLAIN);
  if (type.type === "scSpecTypeMuxedAddress") return isAddress(value, WITH_MUXED);
  const wanted = SCALARS.get(type.type);
  return wanted === undefined || value?.type === wanted;
}

/** The strkey of an account or contract address, or null. */
export function plainAddress(value: xdr.ScVal | null, only?: "contract"): string | null {
  if (!isAddress(value, only ? ["scAddressTypeContract"] : PLAIN)) return null;
  return value === null ? null : rawValue(value);
}
