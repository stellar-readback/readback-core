// Asks public servers about packages. Only public package names and versions go out.
import type { Finding } from "./findings.ts";
import type { Package } from "./package-rules.ts";

const OSV = "https://api.osv.dev/v1/querybatch";
const BATCH = 500;
/** Most harmful versions are found and removed in some days. */
const MIN_AGE_DAYS = 7;
const DAY = 86_400_000;

async function ask(fetcher: typeof fetch, url: string, init?: RequestInit): Promise<unknown> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(20_000) });
      if (response.ok) return await response.json();
      last = new Error(`${new URL(url).host} gave status ${response.status}.`);
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

/** Finds packages that OSV lists as malware (`MAL-…`). Throws if OSV does not answer: no answer is not "no malware". */
export async function findMalware(file: string, packages: Package[], fetcher: typeof fetch = fetch): Promise<Finding[]> {
  const found: Finding[] = [];
  for (let start = 0; start < packages.length; start += BATCH) {
    const part = packages.slice(start, start + BATCH);
    const body = JSON.stringify({ queries: part.map(({ name, version }) => ({ version, package: { name, ecosystem: "npm" } })) });
    const reply = await ask(fetcher, OSV, { method: "POST", body }) as { results?: { vulns?: { id: string }[] }[] };
    if (reply.results?.length !== part.length) throw new Error("OSV did not answer for each package.");
    reply.results.forEach(({ vulns }, index) => {
      const ids = (vulns ?? []).map(({ id }) => id).filter((id) => id.startsWith("MAL-"));
      const item = part[index];
      if (item && ids.length > 0) found.push({ level: "block", file, message: `${item.name} ${item.version} is known malware (${ids.join(", ")}).` });
    });
  }
  return found;
}

/** Finds versions that are very new. */
export async function findYoung(file: string, packages: Package[], now: number, fetcher: typeof fetch = fetch): Promise<Finding[]> {
  const check = async ({ name, version }: Package): Promise<Finding[]> => {
    const reply = await ask(fetcher, `https://registry.npmjs.org/${name.replace("/", "%2F")}`) as { time?: Record<string, string> };
    const published = Date.parse(reply.time?.[version] ?? "");
    if (Number.isNaN(published)) return [{ level: "block", file, message: `The npm registry does not have ${name} ${version}.` }];
    const days = Math.floor((now - published) / DAY);
    return days >= MIN_AGE_DAYS ? [] : [{ level: "review", file, message: `${name} ${version} is only ${days} days old.` }];
  };
  const found: Finding[] = [];
  for (let start = 0; start < packages.length; start += 10) {
    found.push(...(await Promise.all(packages.slice(start, start + 10).map(check))).flat());
  }
  return found;
}
