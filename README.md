# readback-core

[![CI](https://github.com/stellar-readback/readback-core/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/stellar-readback/readback-core/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/stellar-readback/readback-core/badge)](https://scorecard.dev/viewer/?uri=github.com/stellar-readback/readback-core)
[![Docs](https://img.shields.io/badge/docs-readback--docs-0f172a.svg)](https://stellar-readback.github.io/readback-docs/)
[![Open the page](https://img.shields.io/badge/open-the_page-17529c.svg)](https://stellar-readback.vercel.app)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

When you sign a Stellar transaction, you agree to everything inside it. Most wallets show a Soroban contract call as raw function names, contract IDs, and unscaled integers, so you cannot see what you are approving.

`readback-core` (`stellar-readback`) is the zero-network TypeScript library that decodes Stellar transactions, Soroban contract calls, and authorization preimages into clear sentences:

> Swap 100 XLM for at least 24 USDC

If any single check fails, `readback-core` never guesses. It drops the label and returns the full raw call together with an exact machine-readable `ReasonCode`.

If you want to inspect a transaction in your browser now, open <https://stellar-readback.vercel.app>. For the full ecosystem reference, open <https://stellar-readback.github.io/readback-docs/>.

---

## Why Readback is different

- **Exact version binding.** Every label file binds to the 64-character SHA-256 Wasm hash of one contract build. If a contract upgrades its code on-chain, old labels stop immediately and Readback shows the raw call.
- **Evidence-backed `auth` rules.** Each label file has a companion review record linking source code and build proof. Without proof, `auth` paths are rejected and authorization entries stay raw.
- **Fail-closed decoding.** Missing contract specs, mismatched argument types, disagreeing token scales, invalid token symbols, or unmapped enums immediately fall back to raw values with a reason code.
- **Zero-network core entry.** Importing `stellar-readback` makes no network requests. Network access lives strictly in the separate `stellar-readback/rpc` entry point.

### Readback and SoroSentinel Guard

The maintainer of Readback also works on [SoroSentinel Guard](https://github.com/SoroSentinel/Sorosentinel-guard). The two tools answer different questions before signing:

| Tool | Question | How |
|---|---|---|
| **Readback** | What does this call mean? | Spec-validated labels per exact contract Wasm hash in English, Spanish, and French |
| **SoroSentinel Guard** | What can this transaction do to my accounts? | Simulation, balance changes, and a list of findings |

Readback does not simulate transactions or score risks. SoroSentinel Guard does not maintain per-version contract labels. Wallets and signers can use both together.

---

## How the 8-step decision pipeline works

For every Soroban contract call, `src/read.ts` runs eight checks in strict order. The first failure stops explanation and produces a raw view (`described: false`):

1. **Resolve contract:** Look up the contract ID via `Resolver.contract(id)` to get a Wasm hash + `ScSpecEntry[]`, a Stellar Asset Contract (SAC), or an unresolved reason.
2. **Verify SAC hash:** For a Stellar asset, recompute `assetContractId(asset, networkPassphrase)` and confirm it matches the contract ID before applying built-in SAC rules.
3. **Parse descriptor:** Load raw JSON text from `DescriptorSource.find(wasmHash)`, parse strictly (rejecting duplicate keys and >500 nesting levels), confirm `wasm_hashes` contains the hash, and find the function entry.
4. **Validate against spec:** Compare every declared field path, format, and option against the Wasm's `contractspecv0` interface.
5. **Check permission rule:** For authorization entries, require an explicit `auth` path on the function descriptor.
6. **Match arguments:** Walk each declared field path through the call's `ScVal` arguments and verify types.
7. **Verify authorizer:** For authorization entries, confirm the address at `auth` matches the entry's authorizer.
8. **Format values:** Scale token amounts (failing if two token sources disagree on decimals or if the symbol is invalid ASCII), format timestamps, durations, percentages, booleans, and enums.

A label is a statement by its author. It does not prove that a contract is honest.

---

## Usage and API reference

The package is not on npm yet. Consume it from a sibling folder (`"stellar-readback": "file:../readback-core"`).

```ts
import { en, readTransaction, toSentence } from "stellar-readback";
import { createRpcResolver } from "stellar-readback/rpc";

const networkPassphrase = "Public Global Stellar Network ; September 2015";
const controller = new AbortController();

const view = await readTransaction(envelopeXdr, {
  networkPassphrase,
  signal: controller.signal,
  maxContracts: 200,
  resolver: createRpcResolver({
    rpcUrl: "https://mainnet.sorobanrpc.com",
    networkPassphrase,
    signal: controller.signal,
  }),
  // Return the raw JSON text of the label file for this Wasm hash, or null.
  descriptors: { find: async (wasmHash) => labels.get(wasmHash) ?? null },
});

for (const { invocation } of view.operations) {
  if (invocation) console.log(toSentence(invocation, en));
}
```

### Main entry (`stellar-readback`)

| Export | What it does |
|---|---|
| `readTransaction(xdr, context)` | Decodes V0, V1, and fee-bump envelopes, conditions, 23 classic operations, contract calls, and authorization trees |
| `readAuthPreimage(xdr, context)` | Decodes a single wallet authorization preimage |
| `readInvocation(call, context)` | Decodes one Soroban contract invocation |
| `parseDescriptor(text)` | Strictly parses descriptor JSON (rejects duplicate keys and deep nesting) and validates top-level structure |
| `validateDescriptor(document, spec)` | Validates every function descriptor and field path against an `ScSpecEntry[]` interface |
| `validateStructure(document)` | Validates descriptor structure offline without a contract spec |
| `toSentence(view, phrases)` / `sentenceParts(view, phrases)` | Renders a sentence string or structured UI parts using a `PhrasePack` |
| `formatAmount`, `formatPercent`, `formatTimestamp`, `formatDuration` | Exact decimal and unit formatters |
| `specFromWasm`, `wasmHash`, `assetContractId` | Extracts `contractspecv0`, computes SHA-256 Wasm hash, and derives SAC IDs |

### RPC entry (`stellar-readback/rpc`)

| Export | What it does |
|---|---|
| `createRpcResolver(options)` | Creates a `Resolver` that batches `getLedgerEntries` (up to 200 keys), retries HTTP 429/502/503/504 once (honoring `Retry-After` up to 3s), supports `AbortSignal`, and checks `asOfLedger` for past transactions |
| `findTransaction(options, hash)` | Fetches a recent transaction envelope, ledger sequence, and success status |
| `fetchWasm(options, hash)` | Downloads Wasm bytecode and verifies its SHA-256 hash matches the requested hash |
| `fetchNetworkPassphrase(options)` | Queries `getNetwork` to verify the RPC server's network passphrase |
| `rpcRequest(options, method, params)` | Low-level JSON-RPC helper with a 15-second timeout |

`stellar-readback/rpc` sends only contract IDs, ledger keys, token contract IDs (simulated with a zero source account), and user-requested transaction hashes. It never sends the pasted transaction envelope.

---

## Mandatory UI display rules

Any wallet or interface displaying `readback-core` output should surface these fields to the signer:

- Always keep the raw call (`raw`) accessible, even when `described: true`.
- Mark `unverified: true` fields clearly (the token contract supplied its own symbol/decimals; any contract can claim any name).
- Report label gaps: `omitted - (outsideFields ?? 0)` unlabeled parameters, `unshownItems` for partially labeled lists, and `unshownMembers` for partially labeled structs or tuples.
- Always show `conditions` (fee, memo, time bounds, ledger bounds, sequence rules, and extra signers). A wrong memo can route an exchange deposit to another customer.
- Surface `tokenFailed: true` (lookup failed — do not claim the token has zero decimals), `extreme: "zero" | "largest"`, and `addressNotSigned: true` (legacy permission where the signature does not cover the address).

---

## Coverage and limits

- **23 classic Stellar operations** explained natively: payment, path payments (strict send/receive), sell/buy/passive offers, create account, change trust, set options, account merge, manage data, create/claim claimable balances, set trustline flags, clawback and clawback claimable balance, begin/end/revoke sponsorship, liquidity pool deposit/withdraw, Soroban extend/restore footprint TTL, and bump sequence. All other operations render raw fields with a note.
- **RPC state limit:** Stellar RPC serves only current ledger state. For past transactions, Readback falls back to raw (`state_changed_since`) if the contract entry changed in a later ledger. Same-ledger upgrade ordering is not exposed by RPC.
- **Auth preimage equivalence:** `address_v2` and `address_with_delegates` sign the same preimage format; `readAuthPreimage` reports `address_v2` for both.
- **Nesting limit:** Deeply nested values (thousands of levels) can be refused to prevent DoS.

---

## Status and conformance kit

This is version `0.1.0`. It follows the **draft** Stellar proposal "Contract Display Descriptors" at commit `19e64bc5f3f48b5ee204181e1745c24640f58653`. Nobody outside the project has audited this code yet.

All **23 / 23 public conformance cases** of the proposal pass. They live in `tests/fixtures/public-cases` (MIT license). Any third-party JavaScript or TypeScript clear-signing reader can run the exact same suite with the conformance kit in [`kit/`](kit/README.md):

```sh
npm run conformance
npm run conformance -- --adapter ./path/to/your-adapter.ts --json
```

---

## For developers

Requirements: Node `22.12+` to consume, Node `22.18+` to develop. This repository needs no sibling repo and requires no runtime environment variables (see [.env.example](.env.example)).

```sh
npm ci
npm run build
npm test
```

| Command | What it does |
|---|---|
| `npm run build` | Compiles TypeScript into `dist/` |
| `npm run typecheck` | Runs `tsc --noEmit` |
| `npm run lint` | Runs ESLint |
| `npm test` | Runs all 794 unit and integration tests |
| `npm run conformance` | Runs the 23 public conformance cases via `kit/` |
| `npm run test:package` | Packs and verifies the npm tarball |

More documents: [Docs site](https://stellar-readback.github.io/readback-docs/), [roadmap](ROADMAP.md), [architecture](docs/ARCHITECTURE.md), [data flow](docs/FLOW.md), [decisions](docs/Decision.md), [project structure](docs/project_structure.md), and [constraints for AI agents](docs/Constraints.md).

## Help and security

| Maintainer | Questions & Issues | Security |
|---|---|---|
| [@Teescom](https://github.com/Teescom) | [Open an issue](https://github.com/stellar-readback/readback-core/issues/new/choose) | [Report privately](https://github.com/stellar-readback/readback-core/security/advisories/new) |

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## The five repos

| Repo | What it is |
|---|---|
| [`readback-core`](https://github.com/stellar-readback/readback-core) | The library that reads a call and explains it |
| [`readback-cli`](https://github.com/stellar-readback/readback-cli) | The command-line tool to write, check, and use label files |
| [`readback-labels`](https://github.com/stellar-readback/readback-labels) | The label files, with the evidence for each one |
| [`readback-web`](https://github.com/stellar-readback/readback-web) | The web page for everybody |
| [`readback-docs`](https://github.com/stellar-readback/readback-docs) | The technical documentation site |

## License

Apache-2.0. See [LICENSE](LICENSE). The public test cases in `tests/fixtures/public-cases` use the MIT license; see [NOTICE](NOTICE).
