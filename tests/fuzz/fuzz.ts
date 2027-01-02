// Deterministic fuzzing harness for XDR decoding and descriptor parsing (Idea #10).
// Verifies that mutated/random inputs only produce ReadbackError or structured parse failures, never uncaught crashes.
import { parseDescriptor, readAuthPreimage, ReadbackError, readTransaction, validateStructure } from "../../src/index.ts";

const ITERATIONS = Number(process.env["FUZZ_ITERATIONS"] ?? "2000");
const MAINNET = "Public Global Stellar Network ; September 2015";

// Deterministic PRNG (Mulberry32) so failures are 100% reproducible.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20270102);

function randomBytes(maxLen: number): Uint8Array {
  const len = Math.floor(rand() * maxLen);
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = Math.floor(rand() * 256);
  return buf;
}

const offlineCtx = {
  networkPassphrase: MAINNET,
  resolver: {
    contract: async () => ({ kind: "unresolved" as const, reason: "contract_unresolved" as const }),
    token: async () => [],
  },
  descriptors: { find: async () => null },
};

const jsonSeeds = [
  "{}",
  '{"version":1,"wasm_hashes":["' + "a".repeat(64) + '"],"functions":{"f":{"intent":"X","fields":[{"path":["a"],"label":"A"}]}}}',
  '{"version":1,"wasm_hashes":[],"functions":{"f":{"intent":"X","auth":["a"],"fields":[]}}}',
  '{"a":1,"a":2}',
  "[".repeat(600) + "]".repeat(600),
];

function mutateText(base: string): string {
  if (base.length === 0 || rand() < 0.25) {
    return Buffer.from(randomBytes(256)).toString("utf8");
  }
  const idx = Math.floor(rand() * base.length);
  const ch = String.fromCharCode(Math.floor(rand() * 128));
  const mode = Math.floor(rand() * 3);
  if (mode === 0) return base.slice(0, idx) + ch + base.slice(idx + 1);
  if (mode === 1) return base.slice(0, idx) + ch + base.slice(idx);
  return base.slice(0, idx) + base.slice(idx + 1);
}

let xdrChecked = 0;
let jsonChecked = 0;

for (let i = 0; i < ITERATIONS; i++) {
  const b64 = Buffer.from(randomBytes(512)).toString("base64");
  for (const fn of [readTransaction, readAuthPreimage]) {
    try {
      await fn(b64, offlineCtx);
    } catch (err) {
      if (!(err instanceof ReadbackError)) {
        throw new Error(`Unexpected non-ReadbackError at iteration ${i}: ${String(err)}`, { cause: err });
      }
    }
    xdrChecked++;
  }

  const seed = jsonSeeds[i % jsonSeeds.length] ?? "{}";
  const mutated = mutateText(seed);
  const parsed = parseDescriptor(mutated);
  if (parsed.ok) {
    validateStructure(parsed.document);
  }
  jsonChecked++;
}

console.log(`Fuzzing passed: ${xdrChecked} XDR reads, ${jsonChecked} descriptor parses (0 unexpected crashes).`);
