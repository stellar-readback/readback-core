// Deterministic structure-aware and random-byte fuzzing harness for XDR decoding and descriptor parsing.
// Verifies that random, bit-flipped, and structure-aware Soroban inputs never trigger uncaught crashes.
import { StrKey, xdr } from "@stellar/stellar-sdk";
import {
  en, parseDescriptor, readAuthPreimage, ReadbackError, readTransaction, toSentence, validateStructure,
} from "../../src/index.ts";

const ITERATIONS = Number(process.env["FUZZ_ITERATIONS"] ?? "2000");
const STRUCTURED_ITERATIONS = Math.max(200, Math.floor(ITERATIONS / 4));
const MAINNET = "Public Global Stellar Network ; September 2015";
const ALICE = StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(1));
const BOB = StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(2));
const CONTRACT_A = StrKey.encodeContract(new Uint8Array(32).fill(0x11));
const CONTRACT_B = StrKey.encodeContract(new Uint8Array(32).fill(0x22));
const HASH_A = "aa".repeat(32);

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

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)] as T;
}

function randomBytes(maxLen: number): Uint8Array {
  const len = Math.floor(rand() * maxLen);
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = Math.floor(rand() * 256);
  return buf;
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const EXTREME_INTS = [
  "0", "1", "-1", "10000000", "9223372036854775807",
  "170141183460469231731687303715884105727",
  "-170141183460469231731687303715884105728",
];
const EXTREME_UINTS = [
  "0", "1", "18446744073709551615",
  "340282366920938463463374607431768211455",
];

function randomScValJson(depth = 0): Json {
  const kind = depth >= 4 ? Math.floor(rand() * 7) : Math.floor(rand() * 9);
  switch (kind) {
    case 0: return "void";
    case 1: return { bool: rand() < 0.5 };
    case 2: return { i128: pick(EXTREME_INTS) };
    case 3: return { u128: pick(EXTREME_UINTS) };
    case 4: return { u64: String(Math.floor(rand() * 1_000_000)) };
    case 5: return { address: pick([ALICE, BOB, CONTRACT_A, CONTRACT_B]) };
    case 6: return { symbol: pick(["swap", "amount", "from", "to", "a_b_c", "x"]) };
    case 7: {
      const len = Math.floor(rand() * 4);
      const items: Json[] = [];
      for (let i = 0; i < len; i++) items.push(randomScValJson(depth + 1));
      return { vec: items };
    }
    default: {
      const keys = ["a", "b", "c", "amount", "token"];
      const len = Math.floor(rand() * 3);
      const entries: Json[] = [];
      for (let i = 0; i < len; i++) {
        entries.push({ key: { symbol: keys[i] ?? "k" }, val: randomScValJson(depth + 1) });
      }
      return { map: entries };
    }
  }
}

const sampleSpec = [
  xdr.ScSpecEntry.fromJson({
    function_v0: {
      doc: "",
      name: "fuzz_fn",
      inputs: [
        { doc: "", name: "p0", type: "address" },
        { doc: "", name: "p1", type: "i128" },
        { doc: "", name: "p2", type: "u64" },
      ],
      outputs: [],
    },
  }) as xdr.ScSpecEntry,
];

const sampleDescriptor = JSON.stringify({
  version: 1,
  wasm_hashes: [HASH_A],
  functions: {
    fuzz_fn: {
      intent: "Fuzz call",
      auth: ["p0"],
      fields: [
        { path: ["p0"], label: "Actor" },
        { path: ["p1"], label: "Amount", format: "amount", decimals: 7 },
        { path: ["p2"], label: "When", format: "timestamp" },
      ],
    },
  },
});

const offlineCtx = {
  networkPassphrase: MAINNET,
  resolver: {
    contract: async (id: string) =>
      id === CONTRACT_A
        ? ({ kind: "wasm" as const, wasmHash: HASH_A, spec: sampleSpec })
        : ({ kind: "unresolved" as const, reason: "contract_unresolved" as const }),
    token: async () => [],
  },
  descriptors: {
    find: async (hash: string) => (hash === HASH_A ? sampleDescriptor : null),
  },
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

function flipBit(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes);
  if (copy.length === 0) return copy;
  const i = Math.floor(rand() * copy.length);
  copy[i] = (copy[i] ?? 0) ^ (1 << Math.floor(rand() * 8));
  return copy;
}

let xdrChecked = 0;
let structuredChecked = 0;
let jsonChecked = 0;

// 1. Random-byte XDR fuzzing and mutated JSON descriptor fuzzing.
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

// 2. Structure-aware Soroban XDR fuzzing (valid envelopes + bit-flipped copies + toSentence checks).
for (let i = 0; i < STRUCTURED_ITERATIONS; i++) {
  const argCount = Math.floor(rand() * 6);
  const args: Json[] = [];
  for (let a = 0; a < argCount; a++) args.push(randomScValJson(0));
  const targetContract = pick([CONTRACT_A, CONTRACT_B]);
  const fnName = pick(["fuzz_fn", "unknown_fn", "transfer"]);
  const subAuth = rand() < 0.5
    ? [{
        credentials: "source_account" as const,
        root_invocation: {
          function: { contract_fn: { contract_address: pick([CONTRACT_A, CONTRACT_B]), function_name: fnName, args: args.slice(0, 3) } },
          sub_invocations: [],
        },
      }]
    : [];
  const env = xdr.TransactionEnvelope.fromJson({
    tx: {
      tx: {
        source_account: ALICE,
        fee: 100 + Math.floor(rand() * 10000),
        seq_num: String(i + 1),
        cond: "none",
        memo: rand() < 0.5 ? "none" : { text: `m${i}` },
        operations: [{
          source_account: null,
          body: {
            invoke_host_function: {
              host_function: { invoke_contract: { contract_address: targetContract, function_name: fnName, args } },
              auth: subAuth,
            },
          },
        }],
        ext: "v0",
      },
      signatures: [],
    },
  });
  const rawBytes = env.toXdr();
  const validB64 = Buffer.from(rawBytes).toString("base64");

  const view = await readTransaction(validB64, offlineCtx);
  for (const op of view.operations) {
    if (op.invocation) toSentence(op.invocation, en);
  }
  structuredChecked++;

  // Bit-flip the valid envelope and ensure only ReadbackError or a valid TransactionView is produced.
  const flippedB64 = Buffer.from(flipBit(rawBytes)).toString("base64");
  try {
    const mutatedView = await readTransaction(flippedB64, offlineCtx);
    for (const op of mutatedView.operations) {
      if (op.invocation) toSentence(op.invocation, en);
    }
  } catch (err) {
    if (!(err instanceof ReadbackError)) {
      throw new Error(`Unexpected non-ReadbackError on bit-flipped envelope ${i}: ${String(err)}`, { cause: err });
    }
  }
  xdrChecked++;
}

console.log(
  `Fuzzing passed: ${xdrChecked} random/mutated XDR reads, ${structuredChecked} structure-aware Soroban reads, ${jsonChecked} descriptor parses (0 unexpected crashes).`,
);
