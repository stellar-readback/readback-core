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

const I64_MAX = (1n << 63n) - 1n;
const U64_MAX = (1n << 64n) - 1n;
const LARGEST: Partial<Record<xdr.ScVal["type"], bigint>> = {
  scvU32: (1n << 32n) - 1n, scvI32: (1n << 31n) - 1n, scvU64: U64_MAX, scvI64: I64_MAX,
  scvU128: (1n << 128n) - 1n, scvI128: (1n << 127n) - 1n,
};

/**
 * Says if a number is 0 or the largest one. The largest i64 and the largest u64 also count in a larger type, because
 * a balance of a Stellar asset cannot be larger, and applications use both to ask for "all". This is a fact about the number. It says nothing about the meaning of the field.
 */
export function extremeOf(value: xdr.ScVal): { extreme?: "zero" | "largest" } {
  const integer = integerOf(value);
  if (integer === 0n) return { extreme: "zero" };
  const largest = LARGEST[value.type];
  if (largest === undefined) return {};
  const smaller = [I64_MAX, U64_MAX].some((limit) => integer === limit && limit < largest);
  return integer === largest || smaller ? { extreme: "largest" } : {};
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
