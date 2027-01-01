// Rules for one changed file. They read it as data and never run it.
import type { ChangedFile, Finding } from "./findings.ts";

/** Files that run, or that change what runs, before a person reads the change in an editor or on a server. */
const SENSITIVE: { test: RegExp; why: string }[] = [
  { test: /^\.github\//, why: "It controls the checks on GitHub" },
  { test: /(^|\/)package\.json$/, why: "It can add a package or a command" },
  { test: /(^|\/)(package-lock|npm-shrinkwrap)\.json$/, why: "It selects the code of each package" },
  { test: /(^|\/)(\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.cjs)$/, why: "It can change the server that packages come from" },
  { test: /(^|\/)(\.vscode|\.idea|\.devcontainer|\.husky)\//, why: "An editor or git can run commands from it" },
  { test: /(^|\/)(AGENTS\.md|CLAUDE\.md|\.cursorrules|\.mcp\.json)$|(^|\/)\.(claude|cursor|codex|gemini)\//, why: "A coding agent follows it" },
  { test: /(^|\/)\.git(attributes|modules)$/, why: "It changes how git reads files" },
  { test: /(^|\/)[\w.-]+\.config\.[cm]?[jt]s$/, why: "A build or test command runs it" },
  { test: /^security\//, why: "It is a part of this check" },
];

const CODE = /\.([cm]?[jt]sx?|json|sh|bash|zsh|py|rb|ps1|bat|cmd|ya?ml|html|css|svg)$/i;
const SCRIPT = /\.([cm]?[jt]sx?|sh|bash|zsh|py|rb|ps1|bat|cmd|ya?ml|html|svg)$/i;
const PROGRAM = /\.(exe|dll|so|dylib|node|jar|class|msi|scr|com|apk|app|dmg|pkg|deb|rpm|bin|pyc|vbs|lnk)$/i;
const ARCHIVE = /\.(zip|tar|t?gz|tgz|bz2|xz|7z|rar)$/i;

const PROGRAM_STARTS = ["7f454c46", "4d5a", "feedface", "feedfacf", "cefaedfe", "cffaedfe", "cafebabe"];

/** Characters that make the text on the screen different from the text that a computer reads. */
// eslint-disable-next-line no-misleading-character-class
const HIDDEN = /[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/u;

const PATTERNS: { test: RegExp; message: string }[] = [
  { test: /\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*["'`]/, message: "It runs text as code." },
  { test: /\bchild_process\b|\bprocess\.binding\b|\bworker_threads\b/, message: "It can start a different program." },
  { test: /\b(curl|wget)\b[^\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(iwr|Invoke-WebRequest|DownloadString)\b/i, message: "It downloads a program and runs it." },
  { test: /\b_0x[0-9a-f]{4,}\b|(\\x[0-9a-f]{2}){12,}|fromCharCode\s*\([^)]*,[^)]*,[^)]*,/i, message: "The code looks hidden on purpose." },
  { test: /\batob\s*\(\s*["'`]|Buffer\.from\s*\(\s*["'`][A-Za-z0-9+/=]{80,}/, message: "It decodes a hidden text." },
  { test: /\.ssh\/|id_rsa|\.aws\/credentials|\.npmrc\b|\.config\/gcloud|\bkeychain\b|wallet\.dat|\.git-credentials/i, message: "It names a file that can have secrets." },
  { test: /\bprocess\.env\b(?!\s*[.[]|\.)|JSON\.stringify\(\s*process\.env/, message: "It reads all environment variables." },
  { test: /\S[ \t]{150,}\S/, message: "There is text far to the right, where a person does not see it." },
];

const MAX_LINE = 1_000;
const MAX_SIZE = 2_000_000;
const URL_HOST = /\b(?:https?|wss?|ftp):\/\/(?:[^\s/@"'`]*@)?([^\s/:?#"'`<>)\\$]+)/gi;
const LOCAL = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[?::1\]?|.*\.(test|example|invalid|localhost)|example\.(com|org|net))$/i;

const isBinary = (bytes: Buffer): boolean => bytes.subarray(0, 8_000).includes(0);

/** The hosts of the addresses in a text, in small letters. */
export function hostsOf(text: string): string[] {
  return [...new Set([...text.matchAll(URL_HOST)].map((match) => (match[1] ?? "").toLowerCase()))].filter((host) => host !== "" && !LOCAL.test(host));
}

/** `knownHost` says if the project already uses a host in its code. */
export function checkFile(file: ChangedFile, knownHost: (host: string) => boolean): Finding[] {
  const { path, mode, before, after } = file;
  const found: Finding[] = [];
  const add = (level: Finding["level"], message: string, line?: number): void => {
    found.push({ level, file: path, message, ...(line === undefined ? {} : { line }) });
  };

  if (HIDDEN.test(path)) add("block", "The file name has hidden characters.");
  const sensitive = SENSITIVE.find(({ test }) => test.test(path));
  if (sensitive) add("review", `${sensitive.why}.`);
  if (after === null) return found;

  if (mode === "120000") add("block", "It is a link to a different file.");
  if (mode === "160000") add("block", "It is a link to a different repository.");
  if (mode === "120000" || mode === "160000") return found;
  if (mode === "100755") add("review", "A computer can run this file directly.");

  const start = after.subarray(0, 4).toString("hex");
  if (PROGRAM.test(path) || PROGRAM_STARTS.some((bytes) => start.startsWith(bytes))) {
    add("block", "It is a program that is already built. Only source code is permitted.");
    return found;
  }
  if (ARCHIVE.test(path)) {
    add("block", "It is an archive, so nobody can read the files in it.");
    return found;
  }
  if (isBinary(after)) {
    add("review", "It is not text, so a person cannot read the change.");
    return found;
  }
  if (after.length > MAX_SIZE) add("review", "The file is very large.");

  const old = new Set(before?.toString("utf8").split("\n"));
  const isScript = SCRIPT.test(path);
  const newHosts = new Set<string>();
  after.toString("utf8").split("\n").forEach((text, index) => {
    if (old.has(text)) return;
    const line = index + 1;
    if (HIDDEN.test(text)) add(CODE.test(path) ? "block" : "review", "The line has hidden characters.", line);
    if (!isScript) return;
    for (const { test, message } of PATTERNS) if (test.test(text)) add("review", message, line);
    if (text.length > MAX_LINE) add("review", `The line has ${text.length} characters, so a person cannot read it.`, line);
    for (const host of hostsOf(text)) {
      if (newHosts.has(host) || knownHost(host)) continue;
      newHosts.add(host);
      add("review", `The code names a new server: ${host}`, line);
    }
  });
  return found;
}
