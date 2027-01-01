import type { Finding } from "./findings.ts";

/** File names and package names come from the change, so they must not become a command for GitHub Actions. */
const data = (text: string): string => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const property = (text: string): string => data(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

export function annotation({ level, file, line, message }: Finding, fails: boolean): string {
  const place = `file=${property(file)}${line === undefined ? "" : `,line=${line}`}`;
  const title = level === "block" ? "Not permitted" : "A maintainer must look at this";
  return `::${fails ? "error" : "warning"} ${place},title=${title}::${data(message)}`;
}

/** `block` always fails. `review` fails only for a change from outside that no maintainer approved. */
export const failsFor = (finding: Finding, accepted: boolean): boolean => finding.level === "block" || !accepted;
