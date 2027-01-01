# Project structure: readback-core

This repo is one npm package, `stellar-readback`. It also holds the documents for all four repos. For the task of each source file, see [ARCHITECTURE.md](ARCHITECTURE.md#2-components).

## Tree

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/        Forms for a problem and an idea
│   ├── dependabot.yml         Weekly npm and GitHub Actions update checks
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci.yml             Build, types, lint and tests
│       ├── malware.yml        Starts the malware check for a pull request and each week
│       └── malware-scan.yml   The steps of that check, for all four repos
├── .editorconfig              Text format: UTF-8, LF, two spaces
├── .gitignore                 Files that git ignores
├── AGENTS.md                  Instructions for coding agents
├── CHANGELOG.md               Changes that users can see
├── CLAUDE.md                  Imports AGENTS.md
├── CODE_OF_CONDUCT.md         Rules for the community
├── CONTRIBUTING.md            How to help
├── LICENSE                    Apache-2.0
├── NOTICE                     Copyright, and the license of the public test cases
├── README.md                  What the library does and how to use it
├── ROADMAP.md                 Remaining tasks. A maintainer updates it
├── SECURITY.md                How to report a security problem
├── docs/
│   ├── ARCHITECTURE.md        Architecture of all four repos
│   ├── ARCHITECTURE_ESSENTIALS.md   The short version. Read it first
│   ├── Constraints.md         What an agent must not touch in this repo
│   ├── Decision.md            Why we chose each library and pattern, for all repos
│   ├── FLOW.md                How user data moves, for all repos
│   ├── PRD.md                 What the product must do, for all repos
│   └── project_structure.md   This file
├── eslint.config.js           Lint rules
├── package.json               Two entry points: "." and "./rpc"
├── package-lock.json
├── security/                  The malware check of pull requests. Not in the npm package
├── src/
│   ├── index.ts               Public exports of the main entry
│   ├── types.ts               Public types, SEP_COMMIT, ReadbackError
│   ├── read.ts                Reads a transaction, a permission or a call
│   ├── descriptor.ts          Reads and checks a label file
│   ├── spec.ts                Contract interface and path steps
│   ├── values.ts              Raw text, paths and value checks
│   ├── gaps.ts                Counts of unlabelled values (`omitted`, `unshownItems`, `unshownMembers`, `outsideFields`)
│   ├── sources.ts             Distinguishes empty answers from failed data sources
│   ├── sac.ts                 Stellar assets and their built-in rules
│   ├── formats.ts             Text for amounts, percentages and times
│   ├── phrases.ts             Sentences and the small English pack
│   ├── json.ts                Strict JSON parser
│   ├── rpc.ts                 Second entry. The only file that uses the network
│   ├── operations/            Classic operation explainers (payments, path payments, offers, new accounts, trustlines, settings, merges)
│   ├── conditions.ts          Transaction fee, memo, time/ledger/sequence preconditions and extra signers
│   ├── signers.ts             All four Stellar signer key types (G, T, X, P)
│   ├── delegates.ts           Delegate account trees on `address_with_delegates` permissions
│   └── type-checks.ts         Compile-time checks comparing our names with the names of the SDK
├── tests/
│   ├── fixtures/
│   │   ├── NOTICE.md          Source of the data
│   │   ├── rpc/               Recorded answers of an RPC server (e.g. archived-contract.json)
│   │   └── public-cases/      Copy of 23 test cases from another project. Do not change
│   ├── helpers/               Builders, fake RPC server, checks. cli and web use some of these
│   ├── integration/           conformance.test.ts: the public cases
│   ├── package/               Tests the packed tarball in an empty consumer folder (`pack.mjs`)
│   └── unit/                  One test file for each subject
├── tsconfig.json              Types for src and tests
├── tsconfig.build.json        Build of src to dist
└── vitest.config.ts           Two test projects: unit and integration
```

## Files that a command makes

Do not edit these by hand.

| Path | Made by | In git |
|---|---|---|
| `dist/` | `npm run build` | No |
| `node_modules/` | `npm ci` | No |
| `package-lock.json` | `npm install` | Yes |

## Where new things go

| New thing | Place |
|---|---|
| A check of a call or a permission | `src/read.ts` |
| A rule for the format of a label file | `src/descriptor.ts` |
| A value format of the SEP | `src/formats.ts`, then `src/descriptor.ts` and `src/read.ts` |
| A public type | `src/types.ts`. Ask first |
| A request to an RPC server | `src/rpc.ts` |
| A public function | Its own file in `src/`, with an export in `src/index.ts`. Ask first |
| A test of one function | `tests/unit/<subject>.test.ts` |
| A value that many tests need | `tests/helpers/` |
| A document about all repos | `docs/` |

`src/operations/` has one file for each classic operation. The other code in `src/` has no subfolders. Terminal output, label files and page text belong in the sibling repos.

## Planned

A scaffold file shows where planned work goes. It has draft types and open questions, but no behavior, and no working file imports it. The tests for it are only `it.todo` lines.

Use these steps to start such a task:

1. Read the open questions in the file. A person must answer them, and must agree to each change of a type that core exports.
2. Write the code and the tests. Replace each `it.todo` line with a real test.
3. Remove the "Scaffold" comment, the row in this table and the "Scaffold" line in `ROADMAP.md`.
4. Remove the path from `exclude` in `tsconfig.build.json`. That list keeps scaffold files out of `dist/`.

| Path | Task | State |
|---|---|---|
| *(none)* | — | — |

### Tasks with no new file

These tasks change files that exist, so there is no scaffold for them.

| Task | File |
|---|---|
| CORE-18 | `src/rpc.ts` |
| CORE-20 | `src/read.ts` |
| CORE-19 | `.github/workflows/ci.yml` |

The other tasks in [ROADMAP.md](../ROADMAP.md) are documents, settings, releases or decisions of a person.
