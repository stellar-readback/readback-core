// CORE-27 (PRD R36): packs stellar-readback, installs the tarball into an empty folder,
// and imports both public entry points ("stellar-readback" and "stellar-readback/rpc").
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const work = mkdtempSync(join(tmpdir(), "readback-core-pack-"));
const packDir = join(work, "pack");
const consumerDir = join(work, "consumer");

const run = (cmd, args, cwd) => {
  execFileSync(cmd, args, { cwd, stdio: "inherit" });
};

try {
  mkdirSync(packDir, { recursive: true });
  mkdirSync(consumerDir, { recursive: true });

  run("npm", ["pack", "--pack-destination", packDir], root);
  const tarballs = readdirSync(packDir).filter((name) => name.endsWith(".tgz"));
  if (tarballs.length !== 1) throw new Error(`Expected 1 tarball in ${packDir}, found ${tarballs.length}`);
  const tarball = join(packDir, tarballs[0]);

  writeFileSync(
    join(consumerDir, "package.json"),
    `${JSON.stringify({ name: "readback-pack-check", private: true, type: "module" }, null, 2)}\n`,
  );

  run("npm", ["install", "--no-audit", "--no-fund", tarball], consumerDir);

  const checkScript = `
    import * as core from "stellar-readback";
    import * as rpc from "stellar-readback/rpc";

    const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
    assert(typeof core.readTransaction === "function", "missing core.readTransaction");
    assert(typeof core.parseDescriptor === "function", "missing core.parseDescriptor");
    assert(typeof core.en === "object" && core.en !== null, "missing core.en");
    assert(typeof core.SEP_COMMIT === "string" && core.SEP_COMMIT.length > 0, "missing core.SEP_COMMIT");

    assert(typeof rpc.createRpcResolver === "function", "missing rpc.createRpcResolver");
    assert(typeof rpc.fetchWasm === "function", "missing rpc.fetchWasm");
    assert(typeof rpc.fetchNetworkPassphrase === "function", "missing rpc.fetchNetworkPassphrase");
    assert(typeof rpc.fetchLatestLedger === "function", "missing rpc.fetchLatestLedger");

    console.log("Pack verification passed: both stellar-readback and stellar-readback/rpc imported cleanly.");
  `;
  run(process.execPath, ["--input-type=module", "-e", checkScript], consumerDir);
} finally {
  rmSync(work, { recursive: true, force: true });
}
