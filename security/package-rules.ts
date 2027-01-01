// Rules for package.json and package-lock.json. They read the files as data and install nothing.
import type { Finding } from "./findings.ts";

const REGISTRY = "https://registry.npmjs.org/";
/** npm runs these commands by itself. */
const AUTOMATIC = ["preinstall", "install", "postinstall", "preprepare", "prepare", "postprepare", "prepublish", "dependencies"];
const GROUPS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] as const;

interface Manifest {
  scripts?: Record<string, string>;
  [group: string]: unknown;
}
export interface LockEntry {
  name?: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
  hasInstallScript?: boolean;
}
export interface Package { name: string; version: string }

const NAME = /^.*node_modules\//;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown): Record<string, unknown> => (isObject(value) ? value : {});

function parse(text: string | null): Record<string, unknown> | null {
  if (text === null) return {};
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

export function checkManifest(file: string, before: string | null, after: string): Finding[] {
  const next = parse(after) as Manifest | null;
  if (!next) return [{ level: "block", file, message: "The file is not correct JSON." }];
  const last: Manifest = parse(before) ?? {};
  const found: Finding[] = [];
  const oldScripts = strings(last.scripts);
  for (const [name, command] of Object.entries(strings(next.scripts))) {
    if (oldScripts[name] === command) continue;
    if (AUTOMATIC.includes(name)) found.push({ level: "block", file, message: `npm runs the command "${name}" by itself at an install.` });
    else found.push({ level: "review", file, message: `The command "${name}" is new or changed.` });
  }
  for (const group of GROUPS) {
    const old = strings(last[group]);
    for (const [name, range] of Object.entries(strings(next[group]))) {
      if (old[name] === range) continue;
      if (typeof range !== "string" || /[:/]/.test(range)) {
        found.push({ level: "block", file, message: `The package ${name} does not come from the npm registry.` });
      } else if (old[name] === undefined) {
        found.push({ level: "review", file, message: `The package ${name} is new.` });
      }
    }
  }
  return found;
}

function entries(text: string | null): Map<string, LockEntry> | null {
  const packages = parse(text)?.["packages"];
  if (text === null) return new Map();
  return isObject(packages) ? new Map(Object.entries(packages) as [string, LockEntry][]) : null;
}

const fromRegistry = ([path, entry]: [string, LockEntry]): boolean => path.includes("node_modules/") && entry.link !== true;
const nameOf = (path: string, entry: LockEntry): string => entry.name ?? path.replace(NAME, "");

/** The registry packages of a lock file. Throws if the file is not correct, so that the check does not pass. */
export function packagesOf(text: string): Package[] {
  const all = entries(text);
  if (!all) throw new Error("package-lock.json is not correct.");
  const found = new Map<string, Package>();
  for (const [path, entry] of [...all].filter(fromRegistry)) {
    const name = nameOf(path, entry);
    const version = entry.version ?? "";
    found.set(`${name}@${version}`, { name, version });
  }
  return [...found.values()];
}

/** The packages in `after` that `before` does not have with the same version. */
export function newPackages(before: string | null, after: string): Package[] {
  const old = new Set((before === null ? [] : packagesOf(before)).map(({ name, version }) => `${name}@${version}`));
  return packagesOf(after).filter(({ name, version }) => !old.has(`${name}@${version}`));
}

export function checkLockFile(file: string, before: string | null, after: string): Finding[] {
  const next = entries(after);
  if (!next) return [{ level: "block", file, message: "The file is not a correct lock file." }];
  const last = entries(before) ?? new Map<string, LockEntry>();
  const block = (message: string): Finding => ({ level: "block", file, message });
  const found: Finding[] = [];
  for (const [path, entry] of next) {
    const old = last.get(path);
    if (path === "" || (old && JSON.stringify(old) === JSON.stringify(entry))) continue;
    if (!fromRegistry([path, entry])) {
      if (!old) found.push(block(`${path} is a link to a folder that the project did not have.`));
      else if (old.resolved !== entry.resolved) found.push(block(`${path} now links to a different folder.`));
      continue;
    }
    const name = nameOf(path, entry);
    const shortName = name.slice(name.lastIndexOf("/") + 1);
    if (entry.resolved !== `${REGISTRY}${name}/-/${shortName}-${entry.version}.tgz`) {
      found.push(block(`${path} does not come from its own page of the npm registry.`));
    }
    if (!entry.integrity?.startsWith("sha512-")) found.push(block(`${path} has no sha512 hash.`));
    if (old && old.version === entry.version && old.resolved === entry.resolved && old.integrity !== entry.integrity) {
      found.push(block(`${path} has a different hash for the same version.`));
    }
    if (entry.name !== undefined && entry.name !== path.replace(NAME, "")) {
      found.push({ level: "review", file, message: `${path} is a different package: ${entry.name}.` });
    }
    if (entry.hasInstallScript && !old?.hasInstallScript) found.push({ level: "review", file, message: `${path} runs a command at an install.` });
  }
  return found;
}
