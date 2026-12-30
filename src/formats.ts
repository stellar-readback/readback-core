/** Exact division by a power of ten, with no trailing zeros and no digit grouping. */
function scale(value: bigint, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0) throw new RangeError("decimals must be a whole number, 0 or more");
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(decimals + 1, "0");
  const cut = digits.length - decimals;
  const fraction = digits.slice(cut).replace(/0+$/, "");
  return (negative ? "-" : "") + digits.slice(0, cut) + (fraction === "" ? "" : `.${fraction}`);
}

/** `value / 10^decimals`, exact. */
export function formatAmount(value: bigint, decimals: number): string {
  return scale(value, decimals);
}

/** The ratio `value / 10^decimals` as a percentage, exact. */
export function formatPercent(value: bigint, decimals: number): string {
  return `${scale(value * 100n, decimals)}%`;
}

const LAST_SECOND = 253402300799n; // 9999-12-31T23:59:59Z

/** An RFC 3339 date and time in UTC, or null when the value has no such form. */
export function formatTimestamp(seconds: bigint): string | null {
  if (seconds < 0n || seconds > LAST_SECOND) return null;
  return new Date(Number(seconds) * 1000).toISOString().replace(".000Z", "Z");
}

/** Days, hours, minutes and seconds, without the units that are zero. */
export function formatDuration(seconds: bigint): string {
  if (seconds < 0n) return `-${formatDuration(-seconds)}`;
  const units: [bigint, string][] = [
    [seconds / 86400n, "d"],
    [(seconds % 86400n) / 3600n, "h"],
    [(seconds % 3600n) / 60n, "m"],
    [seconds % 60n, "s"],
  ];
  const parts = units.filter(([n]) => n > 0n).map(([n, unit]) => `${n}${unit}`);
  return parts.length === 0 ? "0s" : parts.join(" ");
}
