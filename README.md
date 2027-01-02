# readback-core

[![CI](https://github.com/stellar-readback/readback-core/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/stellar-readback/readback-core/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Open the page](https://img.shields.io/badge/open-the_page-17529c.svg)](https://stellar-readback.vercel.app)

When you sign a transaction, you agree to everything in it. Most wallets show a contract call as a list of codes, so you cannot see what you agree to.

Readback reads the call and says it back in plain words:

> Swap 100 XLM for at least 24 USDC

![The Readback page explains a contract call: "Swap 100 XLM for at least 24 USDC", then the values, what Readback does not know, and that no person has reviewed the labels](https://raw.githubusercontent.com/stellar-readback/readback-web/main/docs/images/swap.png)

If it is not sure, it does not guess. It shows the full call and tells you why there is no explanation.

This repo is the library. If you want to read a transaction now, open <https://stellar-readback.vercel.app>.

## What is different here

Readback says what a **contract call** means, with words that belong to one exact version of the contract:

- **Exact version.** Each label file belongs to the hash of the contract code. If the contract gets new code, the labels stop, and you see the raw call.
- **Evidence.** Each label file has a review file: where the source code is, and what proves that the contract on the network came from it. If there is no proof, the file says so.
- **No guess.** If one check fails, there is no explanation, only the raw call and the reason.

**Readback and SoroSentinel Guard.** The maintainer of Readback also works on [SoroSentinel Guard](https://github.com/SoroSentinel/Sorosentinel-guard). The two answer different questions:

| | Question | How |
|---|---|---|
| Readback | What does this call mean? | Labels for each contract version, in English, Spanish and French |
| Guard | What can this transaction do to my accounts? | Simulation, balance changes, and a list of findings |

Readback does not simulate, and it does not look for risks. Guard has no labels for each contract. You can use the two together.

## How it works

1. A developer writes a **label file** for a contract. It gives a plain name to each value.
2. Readback finds the contract on the network and compares the label file with the interface of the contract.
3. If each check is correct, Readback shows the labels. If one check fails, Readback shows the raw call and a reason.

A label is a statement by its author. It does not show that a contract is honest.

## Use it

The package is not on npm yet. Use it from a folder beside your project (`"stellar-readback": "file:../readback-core"`).

```ts
import { en, readTransaction, toSentence } from "stellar-readback";
import { createRpcResolver } from "stellar-readback/rpc";

const networkPassphrase = "Public Global Stellar Network ; September 2015";
const view = await readTransaction(envelopeXdr, {
  networkPassphrase,
  resolver: createRpcResolver({ rpcUrl: "https://mainnet.sorobanrpc.com", networkPassphrase }),
  // Return the JSON text of the label file for this Wasm hash, or null.
  descriptors: { find: async (wasmHash) => labels.get(wasmHash) ?? null },
});

for (const { invocation } of view.operations) {
  if (invocation) console.log(toSentence(invocation, en));
}
```

| Function | What it does |
|---|---|
| `readTransaction(xdr, context)` | Reads a transaction and its permissions |
| `readAuthPreimage(xdr, context)` | Reads one permission that a wallet must sign |
| `readInvocation(call, context)` | Reads one contract call |
| `parseDescriptor(text)` | Reads a label file and checks its format |
| `validateDescriptor(document, spec)` | Compares a label file with a contract interface |
| `toSentence(view, phrases)` | Makes one sentence |

`stellar-readback/rpc` reads contracts from a Stellar RPC server. It sends contract IDs, ledger keys and transaction hashes. It never sends the transaction itself. If the server answers with HTTP 429, 502, 503 or 504, it retries once within the request timeout (following `Retry-After` up to 3 seconds).

## What to show to a person

- Always make the raw call available (`raw`), also when there is an explanation.
- `unverified` means that the token contract gave its own name and scale. Any contract can use any name.
- `omitted` counts the parameters with no label. `unshownItems` counts the list items with no label, and `unshownMembers` counts the members of a struct or a tuple. Tell the reader about them. Subtract `outsideFields` from `omitted`: these fields point outside a list and are not values.
- `conditions` has the fee, the memo and the time limits. A wrong memo can send a payment to a different customer of an exchange.
- `tokenFailed` means that a request failed. Do not say that the token has no scale.
- `extreme` means that an amount is 0, or the largest number of its type.
- `addressNotSigned` means that a permission has the old form, in which the signature does not cover the address.

## Limits

- Readback explains contract calls and 23 classic operations: payment, path payments, sell/buy/passive offers, new account, trustline, account settings, account merge, manage data, claimable balances, trustline flags, clawback, reserve sponsorship, liquidity pool deposit/withdraw, Soroban footprint TTL/restore, and bump sequence. For each other operation, it shows the raw contents and says that it does not explain them.
- An RPC server gives only the current state of a contract. For a transaction that already ran, Readback shows the raw call if the contract changed in a later ledger. If it changed in the same ledger, the order is not known, and Readback uses the current state.
- The data that a wallet signs is the same for "address V2" and for "address with delegates" permissions. `readAuthPreimage` gives `address_v2` for both.
- A transaction with thousands of levels of nested values can be refused.

## Status

This is version 0.1.0. It follows a **draft** standard, the Stellar proposal "Contract Display Descriptors", at commit `19e64bc5f3f48b5ee204181e1745c24640f58653`. The draft can change. Nobody outside the project has audited this code.

All 23 public test cases of the proposal agree with this library. They are in `tests/fixtures`, with their MIT license. Any JavaScript or TypeScript reader can run the same cases with the conformance kit in [`kit/`](kit/README.md).

## For developers

To use this package, you need Node 22.12 or later. To develop it, you need Node 22.18 or later. This repo uses no sibling repo.

```sh
npm ci
npm run build
```

| Command | What it does |
|---|---|
| `npm run build` | Makes `dist/` |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm test` | Runs the unit and integration tests |
| `npm run conformance` | Runs the 23 public conformance cases via `kit/` |
| `npm run test:package` | Packs and checks the built package tarball |

More documents: [roadmap](ROADMAP.md), [project structure](docs/project_structure.md), [constraints for AI agents](docs/Constraints.md), [architecture](docs/ARCHITECTURE.md), [data flow](docs/FLOW.md) and [decisions](docs/Decision.md).

## Help

You can help with code, labels or words. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup in one block, and the [open issues](https://github.com/stellar-readback/readback-core/issues) say what is necessary.

| Maintainer | Questions | Security problems |
|---|---|---|
| [@Teescom](https://github.com/Teescom) | [Open an issue](https://github.com/stellar-readback/readback-core/issues/new/choose) | [Report in private](https://github.com/stellar-readback/readback-core/security/advisories/new) |

## The four repos

| Repo | What it is |
|---|---|
| [`readback-core`](https://github.com/stellar-readback/readback-core) | The library that reads a call and explains it |
| [`readback-cli`](https://github.com/stellar-readback/readback-cli) | The command line tool to write, check and use label files |
| [`readback-labels`](https://github.com/stellar-readback/readback-labels) | The label files, with the evidence for each one |
| [`readback-web`](https://github.com/stellar-readback/readback-web) | The web page for everybody |

## License

Apache-2.0. See [LICENSE](LICENSE). The public test cases in `tests/fixtures/public-cases` have an MIT license. See [NOTICE](NOTICE).
