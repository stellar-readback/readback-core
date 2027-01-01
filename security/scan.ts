// Looks for malware. Use:
//   node security/scan.ts packages <repo folder>    Compares all packages with the list of known malware
//   node security/scan.ts change <repo folder>      Checks a pull request (BASE_SHA, HEAD_SHA, SAME_REPO, REPO, PR_NUMBER, GH_TOKEN)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isApproved } from "./approval.ts";
import { checkFile } from "./file-rules.ts";
import type { Finding } from "./findings.ts";
import { Repo } from "./git.ts";
import { checkLockFile, checkManifest, newPackages, packagesOf } from "./package-rules.ts";
import { findMalware, findYoung } from "./registry.ts";
import { annotation, failsFor } from "./report.ts";

const LOCK = "package-lock.json";

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The variable ${name} is missing.`);
  return value;
}

async function scanChange(folder: string): Promise<Finding[]> {
  const repo = new Repo(folder);
  const head = need("HEAD_SHA");
  const base = repo.mergeBase(need("BASE_SHA"), head);
  const files = repo.changes(base, head);
  const known = new Map<string, boolean>();
  const knownHost = (host: string): boolean => {
    const answer = known.get(host) ?? repo.codeHas(base, host);
    known.set(host, answer);
    return answer;
  };
  const found = files.flatMap((file) => {
    const before = file.before?.toString("utf8") ?? null;
    const after = file.after?.toString("utf8");
    const name = file.path.split("/").at(-1);
    return [
      ...checkFile(file, knownHost),
      ...(after !== undefined && name === "package.json" ? checkManifest(file.path, before, after) : []),
      ...(after !== undefined && name === LOCK ? checkLockFile(file.path, before, after) : []),
    ];
  });
  const lock = repo.read(head, LOCK);
  if (lock === null) return [...found, { level: "block", file: LOCK, message: "The lock file is missing." }];
  if (found.some(({ level, file }) => level === "block" && file === LOCK)) return found;
  found.push(...await findMalware(LOCK, packagesOf(lock)));
  found.push(...await findYoung(LOCK, newPackages(repo.read(base, LOCK), lock), Date.now()));
  return found;
}

async function main([command, folder]: string[]): Promise<number> {
  if (folder === undefined || (command !== "packages" && command !== "change")) throw new Error("Use: scan.ts packages|change <repo folder>");
  if (command === "packages") {
    const packages = packagesOf(readFileSync(join(folder, LOCK), "utf8"));
    const found = await findMalware(LOCK, packages);
    for (const finding of found) console.log(annotation(finding, true));
    console.log(`${packages.length} packages checked. ${found.length} are known malware.`);
    return found.length === 0 ? 0 : 1;
  }
  const found = await scanChange(folder);
  const needsReview = found.some(({ level }) => level === "review");
  // Only a person with write access can make a branch in the same repository.
  const accepted = process.env["SAME_REPO"] === "true" || (needsReview && await isApproved({
    repo: need("REPO"), number: Number(need("PR_NUMBER")), head: need("HEAD_SHA"), token: need("GH_TOKEN"),
  }));
  const failed = found.filter((finding) => failsFor(finding, accepted));
  for (const finding of found) console.log(annotation(finding, failed.includes(finding)));
  if (found.length === 0) console.log("No rule found a problem. This is not a proof: a person must still read the change.");
  else if (failed.length === 0) console.log(`${found.length} places to look at. None stops the merge.`);
  else if (failed.some(({ level }) => level === "block")) console.log("This change has something that is not permitted.");
  else console.log("A maintainer must read these places. If they are correct: approve this commit, then run this job again.");
  return failed.length === 0 ? 0 : 1;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  // A check that did not finish must not look like a check that passed.
  console.error(annotation({ level: "block", file: LOCK, message: `The check did not finish: ${error instanceof Error ? error.message : String(error)}` }, true));
  process.exitCode = 1;
}
