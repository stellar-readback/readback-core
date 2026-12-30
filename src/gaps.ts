import type * as xdr from "@stellar/stellar-sdk/xdr";
import type { CompiledPath } from "./descriptor.ts";
import { type Input, type SpecIndex, stepInto } from "./spec.ts";
import type { PathStep } from "./types.ts";

/** What the labels of one described call do not show. */
export interface LabelGaps {
  /** As the standard demands: parameters that no field shows, plus fields that point outside a list. */
  omitted: number;
  /** List items that no path enters. */
  unshownItems: number;
  /** Members of a struct or tuple that no path reaches, when a path reaches another member of it. */
  unshownMembers: number;
  /** Subset of `omitted` for fields that point outside a list. These are not values in the call. */
  outsideFields: number;
}

/**
 * Counts unlabelled values for a described call in a single walk over all paths:
 * - `omitted`: unlabelled parameters + `skipped` fields outside a list (SEP)
 * - `outsideFields`: `skipped` fields outside a list
 * - `unshownItems`: list elements in entered vectors that no path reaches
 * - `unshownMembers`: members in entered structs or tuples that no path reaches
 */
export function measureGaps(
  paths: CompiledPath[],
  inputs: Input[],
  args: xdr.ScVal[],
  spec: SpecIndex,
  listed: ReadonlySet<PathStep | undefined>,
  skipped: number,
): LabelGaps {
  const lists = new Map<string, { size: number; reached: Set<number> }>();
  const containers = new Map<string, { size: number; reached: Set<string | number> }>();

  for (const { steps } of paths) {
    const position = inputs.findIndex((i) => i.name === steps[0]);
    let type = inputs[position]?.type;
    let value: xdr.ScVal | undefined = args[position];
    const place: (string | number)[] = [position];

    for (const pathStep of steps.slice(1)) {
      const next = type && stepInto(spec, type, pathStep);
      if (!value || !next?.ok) break;
      const key = JSON.stringify(place);

      if (next.step.how === "member") {
        const { name } = next.step;
        if (type?.type === "scSpecTypeUdt") {
          const members = spec.structs.get(type.udt.name.toJson());
          if (members) {
            const seen = containers.get(key) ?? { size: members.length, reached: new Set<string | number>() };
            seen.reached.add(name);
            containers.set(key, seen);
          }
        }
        value = value.type === "scvMap" ? value.map?.find((e) => e.key.type === "scvSymbol" && e.key.sym.toJson() === name)?.val : undefined;
        place.push(name);
      } else {
        if (value.type !== "scvVec" || value.vec === null) break;
        const list: xdr.ScVal[] = value.vec;
        const index = next.step.index < 0 ? list.length + next.step.index : next.step.index;
        if (next.step.how === "element") {
          const seen = lists.get(key) ?? { size: list.length, reached: new Set<number>() };
          if (list[index] !== undefined) seen.reached.add(index);
          lists.set(key, seen);
        } else {
          const seen = containers.get(key) ?? { size: next.step.arity, reached: new Set<string | number>() };
          if (list[index] !== undefined) seen.reached.add(index);
          containers.set(key, seen);
        }
        value = list[index];
        place.push(index);
      }
      type = next.type;
    }
  }

  const unshownItems = [...lists.values()].reduce((sum, { size, reached }) => sum + size - reached.size, 0);
  const unshownMembers = [...containers.values()].reduce((sum, { size, reached }) => sum + size - reached.size, 0);
  const omitted = inputs.filter((i) => !listed.has(i.name)).length + skipped;
  return { omitted, unshownItems, unshownMembers, outsideFields: skipped };
}
