// Reads a change from the git database. It never checks out the files, so nothing of the change can run.
import { spawnSync } from "node:child_process";
import type { ChangedFile } from "./findings.ts";

const NO_FILE = /^0+$/;

export class Repo {
  private readonly folder: string;
  constructor(folder: string) {
    this.folder = folder;
  }

  private run(args: string[], accept: number[] = [0]): { status: number; stdout: Buffer } {
    const { status, stdout, stderr } = spawnSync("git", ["-C", this.folder, ...args], { maxBuffer: 200_000_000 });
    if (status === null || !accept.includes(status)) throw new Error(`git ${args[0]} failed: ${String(stderr)}`);
    return { status, stdout };
  }

  mergeBase(base: string, head: string): string {
    return this.run(["merge-base", base, head]).stdout.toString("utf8").trim();
  }

  /** A file of a commit as text, or null if the commit does not have it. */
  read(commit: string, path: string): string | null {
    if (this.run(["ls-tree", "-z", commit, "--", path]).stdout.length === 0) return null;
    return this.run(["cat-file", "blob", `${commit}:${path}`]).stdout.toString("utf8");
  }

  changes(base: string, head: string): ChangedFile[] {
    const parts = this.run(["diff-tree", "-r", "-z", "--raw", "--no-renames", "--no-abbrev", base, head]).stdout.toString("utf8").split("\0");
    const files: ChangedFile[] = [];
    for (let index = 0; index + 1 < parts.length; index += 2) {
      const [oldMode = "", mode = "", oldId = "", id = ""] = (parts[index] ?? "").slice(1).split(" ");
      const blob = (blobId: string, blobMode: string): Buffer | null => {
        if (NO_FILE.test(blobId)) return null;
        return blobMode === "160000" ? Buffer.alloc(0) : this.run(["cat-file", "blob", blobId]).stdout;
      };
      files.push({ path: parts[index + 1] ?? "", mode, before: blob(oldId, oldMode), after: blob(id, mode) });
    }
    return files;
  }

  /** If the code of a commit has this text. Documents and data do not count. */
  codeHas(commit: string, text: string): boolean {
    const code = ["*.ts", "*.tsx", "*.js", "*.mjs", "*.yml", "*.sh", "*.html", "*.svg"];
    return this.run(["grep", "-q", "-i", "-F", "-e", `//${text}`, commit, "--", ...code], [0, 1]).status === 0;
  }
}
