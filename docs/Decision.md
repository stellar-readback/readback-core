# Readback: decision log

This file says **why** we chose a library or a pattern, for all four repos. [ARCHITECTURE.md](ARCHITECTURE.md) says what we use.

An AI coding agent made most of the technical choices in this file. **No person has reviewed each one.** Many reasons were not written down at that time. This file was written later, and it follows these rules:

- **Why** has a reason only if it is in the code, a document, the SEP, the project plan (a private file that is not in the repos) or the limits of a package. The entry names that source.
- If not, the entry says "Reason not recorded". A "Likely reason" is a guess.
- "Other options" are facts for a comparison. They do not say that somebody considered them.
- The date is the first commit with the decision. The real choice can be some days older.

"SEP" is the draft standard "Contract Display Descriptors" at the commit in `SEP_COMMIT` ([`src/types.ts`](../src/types.ts)).

Status: **accepted** means that the project owner decided it, or that the SEP demands it. **To be reviewed** means that an agent decided it and no person has confirmed it.

## How to add an entry

Add it at the end, with the next free ID. Do not change the reason of an old entry. If a decision changes, add a new entry and write "replaced by D…" in the old status.

```md
### D… Short title

- **Date / status:** YYYY-MM-DD, to be reviewed
- **Decision:** what we do
- **Context:** the problem and the limits
- **Other options:** facts about each one
- **Why:** the reason, and where it is recorded
- **Cost:** what becomes worse
- **Reconsider when:** a fact that would change the decision
```

## Product and standard

### D1 Follow a draft SEP at one fixed commit

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** Core follows the draft at one commit, and `SEP_COMMIT` names it.
- **Context:** The draft has no number and is not final.
- **Other options:** An own format would not work with other tools. The newest draft can change without notice.
- **Why:** Recorded in the project plan: the draft can change, so record the commit.
- **Cost:** A change of the draft can touch the parser, 14 label files, the schemas and the editor (B10).
- **Reconsider when:** The draft gets a number, becomes final, or stops.

### D2 Four repos

- **Date / status:** 2026-12-30, accepted by the project owner
- **Decision:** Core, CLI, labels and web are separate repos.
- **Context:** A review recommended to merge core, CLI and web (O1 in [ARCHITECTURE.md](ARCHITECTURE.md#123-what-is-overengineered)).
- **Other options:** One repo with workspaces needs one CI file and no manual copy.
- **Why:** Recorded in O1: each part has its own scope, issues and contributors. The project plan adds that label data has different reviewers and a different release rate.
- **Cost:** Four CI files, `file:` links, a manual label copy, and a change in core can break three repos (B9).
- **Reconsider when:** The project owner asks. An agent does not propose it.

### D3 Raw call and a reason code when a check fails

- **Date / status:** 2026-12-30, accepted (the SEP demands the raw view)
- **Decision:** One failed check makes the full call raw, with a `ReasonCode`. Nothing from the label file is shown.
- **Context:** A wrong explanation is worse than none.
- **Other options:** Show the fields that pass and hide the others.
- **Why:** Raw view: recorded in the SEP. If one value does not fit, the description no longer fits the call, and one rule is easier to implement in the same way. Fixed codes: recorded in O12, each code tells a wallet something different.
- **Cost:** One bad value removes many good labels. Each new code needs text in core and in three phrase packs.
- **Reconsider when:** The SEP changes this rule.

### D4 Label files bind to a Wasm hash

- **Date / status:** 2026-12-30, accepted (the SEP demands it)
- **Decision:** The key of a label file is a Wasm hash, not a contract ID.
- **Context:** A contract can get new code at the same ID.
- **Other options:** A contract ID is easier for people, and it can tell two contracts with the same code apart.
- **Why:** Recorded in the SEP: the interface belongs to the Wasm, the hash cannot change, and a file for an ID would describe the wrong code after an upgrade.
- **Cost:** An upgrade removes the explanation (B6). Contracts with the same code get the same labels (E5).
- **Reconsider when:** The SEP changes this rule.

### D5 Three files for each contract

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** `descriptors/`, `reviews/` and `specs/` have one file each for a Wasm hash.
- **Context:** A label file needs evidence and an interface for the check.
- **Other options:** One file with all parts would not have the form of the SEP.
- **Why:** Recorded in O11: they have different owners. The descriptor has the exact form of the SEP, the review is the evidence of a person, and the interface permits a check with no network.
- **Cost:** Three files must stay equal in name and hash. `npm run check` finds a difference.
- **Reconsider when:** The SEP gets fields for a source and a review.

### D6 All label files start as a draft, and only a person sets `reviewed`

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The status is `draft` until a person who did not write the file compares it with the source.
- **Context:** An agent wrote the first files.
- **Other options:** No status, or an automatic status after the check passes.
- **Why:** The rule is recorded in the project plan and in `CONTRIBUTING.md` of `readback-labels`. Its reason is not recorded there. Likely reason: the check compares names and types, and it cannot know if a label is true.
- **Cost:** All 14 files are drafts now, and there is no reviewer.
- **Reconsider when:** There is a review process with named people.

### D7 Phrase packs outside the label file, with whole sentences

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** A phrase pack has a title and a sentence template for each English intent, and a translation for each label.
- **Context:** The SEP permits only English in a label file.
- **Other options:** Translate each word and join the parts. The word order is then wrong in some languages.
- **Why:** Outside the file: recorded in the project plan, because the draft permits only English. Whole sentences: Reason not recorded. Likely reason: each language can have its own word order.
- **Cost:** Each intent needs work in three packs. 16 of 24 intents have only a title (E10). A template can be wrong for some calls.
- **Reconsider when:** The SEP adds translations or fixed names for intents.

### D8 Ask before a hash is sent

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The web page asks a question, and the CLI needs `--hash`, before 64 hex characters go to the server.
- **Context:** A raw private key can have the same form as a transaction hash.
- **Other options:** Send it immediately, or do not accept a hash.
- **Why:** Recorded in `src/show.ts` of the CLI, `lib/reader.ts` of the web app, two commits and O14: it prevents the loss of a private key.
- **Cost:** One more click or option.
- **Reconsider when:** There is a certain way to know a hash from a key. We know of none.

### D9 Raw result for an old transaction if the contract changed later

- **Date / status:** 2026-12-30, accepted (the SEP demands the state of that ledger)
- **Decision:** If the contract entry changed after the ledger of the transaction, the reason is `state_changed_since`.
- **Context:** An RPC server gives only the current state.
- **Other options:** A server with full history could give the old state. It is one more service.
- **Why:** Recorded in the project plan and the SEP: a transaction that ran must use the contract state of its ledger.
- **Cost:** Too many calls become raw, because each write to the contract entry counts as a change (B4).
- **Reconsider when:** A source for old contract state is available.

## Core

### D10 No network in the main entry, and data sources from the caller

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The caller gives a `Resolver` and a `DescriptorSource`. Only `stellar-readback/rpc` makes requests.
- **Context:** Core runs in Node.js and in the browser, for different apps.
- **Other options:** Core could ask one fixed server.
- **Why:** Reason not recorded. Likely reason: a wallet can use its own data source, and tests need no network. The web examples and the label editor use this now.
- **Cost:** More setup for the caller. Core hides resolver errors, so the apps wrap the resolver (B2).
- **Reconsider when:** Most callers write the same resolver code.

### D11 An own strict JSON parser

- **Date / status:** 2026-12-30, accepted (the SEP demands the rule)
- **Decision:** `src/json.ts` reads label files.
- **Context:** The SEP says that a document with duplicate keys is invalid.
- **Other options:** `JSON.parse` keeps the last duplicate and gives no error. A package would be one more dependency.
- **Why:** The rule is recorded in the SEP and `src/json.ts`. Why we wrote it and did not use a package: Reason not recorded. Likely reason: it is only 150 lines.
- **Cost:** We must keep a parser correct.
- **Reconsider when:** JavaScript gets a built-in parser that refuses duplicate keys.

### D12 `bigint` for on-chain integers

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** 64-bit, 128-bit and 256-bit integers are `bigint`, and formats use integer arithmetic.
- **Context:** A Stellar amount can have 128 bits.
- **Other options:** `number` is exact only up to 2^53 − 1. A decimal package is one more dependency.
- **Why:** The rule is in the project plan with no reason. Likely reason: `number` would change large amounts.
- **Cost:** `JSON.stringify` cannot write a `bigint`, so views have text values.
- **Reconsider when:** There is no known reason.

### D13 `@stellar/stellar-sdk` 17.5 for XDR

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** All repos use the SDK, mostly its `/xdr` part.
- **Context:** Core must decode transactions, permissions and contract interfaces.
- **Other options:** Own XDR code is much work and a risk.
- **Why:** Reason not recorded. Likely reason: it is the JavaScript SDK of Stellar, and 17.5.0 was the newest version when we checked on 2026-12-30.
- **Cost:** The SDK installs packages that core does not use, such as `axios` (B13). It can also sign, but Readback must not use that part.
- **Reconsider when:** There is a small package with only XDR, or a new protocol needs a newer version (B12).

### D14 `@noble/hashes` for SHA-256

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** Core computes hashes with `@noble/hashes`.
- **Context:** Core compares contract IDs and Wasm hashes in Node.js and in the browser.
- **Other options:** `node:crypto` does not run in a browser. Web Crypto needs no package, but it is asynchronous.
- **Why:** Reason not recorded. Likely reason: the same synchronous code runs in both places.
- **Cost:** One of only two runtime dependencies of core.
- **Reconsider when:** The functions that use it can be asynchronous.

## Web

### D15 All reading in the browser

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** There is no API route and no server action. The browser decodes the text.
- **Context:** The pasted text can be private, or can be a secret by mistake.
- **Other options:** A server could cache contract data and hide the address of the person from the RPC server. But it would receive the text or parts of it.
- **Why:** Recorded as a safety rule (S6 in [PRD.md](PRD.md#5-safety-requirements)): never send the pasted transaction to a server.
- **Cost:** The RPC server sees the internet address of each person. There is no shared cache.
- **Reconsider when:** Do not reconsider this for the pasted text. A cache for public contract data only is a different question.

### D16 Next.js

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The web app uses Next.js 16 and React 19. The three pages are made at build time.
- **Context:** The app needs three pages and no server logic.
- **Other options:** A static site tool, such as Vite with React, is smaller.
- **Why:** Reason not recorded. The project plan names Next.js with "a small API", but the app has no API now, so that is not a reason.
- **Cost:** A large framework for three pages. The security headers in `next.config.ts` need `next start` or a host that supports them. A plain static export does not send them.
- **Reconsider when:** We choose a host for the public page.

### D17 No UI kit and no CSS framework

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The app uses HTML elements and one file, `app/globals.css`.
- **Context:** Three pages with few controls.
- **Other options:** A UI kit gives finished controls. It also adds code, and a design that we must change.
- **Why:** Reason not recorded. Likely reason: a few pages do not need it, and native controls work with a keyboard.
- **Cost:** We write and test each style.
- **Reconsider when:** The app needs a complex control, such as a dialog or a list with search.

### D18 Label data as a copy in the web app

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** `npm run labels` copies the bundle to `data/labels.json`, and the copy is in git.
- **Context:** `readback-labels` is not published.
- **Other options:** Load it when the page runs: one more request, and a change with no review in the web repo. Make it in the build: the build then needs the labels repo.
- **Why:** Reason not recorded. Likely reason: the web app builds without `readback-labels`, and the page needs no request for labels.
- **Cost:** The copy can become old (B11). It is 224 KB before compression (O5). A new label needs a new web build.
- **Reconsider when:** The labels have a published package.

### D19 Inline scripts and styles in the security policy

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** The policy permits `'unsafe-inline'` for scripts and styles. Connections go only to the site and the listed servers.
- **Context:** Next.js puts inline scripts in the pages that it makes.
- **Other options:** A nonce for each request needs pages that a server makes for each request.
- **Why:** Reason not recorded. Likely reason: the pages are made at build time, so they cannot have a new nonce.
- **Cost:** The policy does not stop an injected inline script. `connect-src` still limits where a script can send data with `fetch`.
- **Reconsider when:** The framework supports hashes for the inline scripts, or we change the framework.

## Tools

### D20 TypeScript 6, not 7

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** `typescript` is `~6.0.0` in all repos.
- **Context:** The newest TypeScript was 7.1.2 on 2026-12-30.
- **Other options:** TypeScript 7 with no type-aware lint tools, or with an ignored package conflict.
- **Why:** Verified in the packages: `typescript-eslint` 8.79.0 and `eslint-config-next` 16.5.3 accept only `>=4.8.4 <6.1.0`.
- **Cost:** We do not get the changes of version 7.
- **Reconsider when:** Both packages accept version 7.

### D21 Vitest and Playwright

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** Vitest runs the unit and integration tests. Playwright with axe runs the browser tests.
- **Context:** The tests are TypeScript and ES modules, and the page needs keyboard and layout tests.
- **Other options:** The test runner in Node.js needs no package, but it has no JSX support for the component test.
- **Why:** Reason not recorded. Likely reason: both read TypeScript with almost no setup.
- **Cost:** Playwright needs a browser download. We test only Chromium now.
- **Reconsider when:** The tests become slow, or a tool stops support for our Node.js version.

### D22 Node.js runs the `.ts` scripts directly

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** `readback-labels` and `readback-web` run `node scripts/*.ts`, with no build step.
- **Context:** The scripts are small and are not published.
- **Other options:** `tsx` is one more package. A build step makes more files.
- **Why:** Reason not recorded. Likely reason: no extra package and no build.
- **Cost:** Development needs Node.js 22.18 or later, where this works without an option. The scripts can use only TypeScript syntax that Node.js can remove.
- **Reconsider when:** A script needs other TypeScript syntax.

### D23 `file:` links between the repos

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** CLI, labels and web use `file:../readback-core`.
- **Context:** `stellar-readback` is not on npm.
- **Other options:** A git address or a workspace. A version from npm is possible only after the release.
- **Why:** Reason not recorded. Likely reason: core is not published, and a link shows a change immediately.
- **Cost:** The repos must be in one parent folder. The CLI cannot be published like this (B3).
- **Reconsider when:** Core is on npm. Then the CLI must change before its release.

### D24 npm

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** npm is the package manager, with a lock file in each repo.
- **Context:** Each repo has one package.
- **Other options:** pnpm and Yarn are separate tools to install.
- **Why:** Reason not recorded. Likely reason: npm comes with Node.js.
- **Cost:** None that we know.
- **Reconsider when:** The repos become one workspace.

### D25 Apache-2.0 license

- **Date / status:** 2026-12-30, to be reviewed
- **Decision:** All four repos have the Apache-2.0 license.
- **Context:** Wallets and other tools can use core.
- **Other options:** MIT is shorter and has no patent text. The public test cases have it, and we keep their license file.
- **Why:** Reason not recorded. Likely reason: it permits commercial use, and it has a patent license.
- **Cost:** A user must keep the license and the `NOTICE` file.
- **Reconsider when:** Only the project owner decides this. A later change needs the agreement of all contributors.

### D26 Show the fee, the memo and the time limits in version 0.1.0

- **Date / status:** 2026-12-30, accepted by the project owner
- **Decision:** Version 0.1.0 reads and shows the maximum fee (and outer/inner fees for fee-bump transactions), the memo, time bounds, ledger bounds, sequence preconditions, and extra signers on `TransactionView.conditions`.
- **Context:** Question 1 in section 9 of the PRD (CORE-13, E1). Two transactions that differ only in fee, memo, or time limits previously produced the same `TransactionView`, and a wrong memo can misdirect exchange deposits.
- **Other options:** Defer these fields to a later version and warn in every result that they are not shown.
- **Why:** A person signing a transaction must see its fee, memo and preconditions before signing. All values are already in the transaction XDR and need no network request.
- **Cost:** Adds `conditions` to `TransactionView` and corresponding presentation in CLI and web.
- **Reconsider when:** Never for safety-critical fields; display details may evolve with user testing.

### D27 Watch `@stellar/stellar-sdk` and `axios` updates via Dependabot

- **Date / status:** 2026-12-31, accepted by the project owner
- **Decision:** Ignore major versions of `@types/node`, because the project supports Node.js 22. Configure `.github/dependabot.yml` in `readback-core` for weekly npm and GitHub Actions update pull requests so new `@stellar/stellar-sdk` releases (including fixes for its pinned `axios` dependency) are surfaced automatically alongside GitHub security advisories.
- **Context:** `@stellar/stellar-sdk` pins `axios` to an exact version (`B13`). Core does not call `axios`, but every consumer of `stellar-readback` installs it, and core cannot override `axios` independently without risking SDK breakage.
- **Other options:** Manual periodic checks of npm advisories, or overriding `axios` via npm `overrides` (which does not propagate cleanly to downstream consumers of a library).
- **Why:** Dependabot requires no extra runtime or dev dependencies, keeps `.github/workflows/ci.yml` at `contents: read`, and opens reviewable pull requests whenever `@stellar/stellar-sdk` ships a version that updates `axios`.
- **Cost:** Weekly dependency pull requests to review and merge.
- **Reconsider when:** `@stellar/stellar-sdk` drops `axios` or unpins its version range.

### D28 Read at most 200 contracts for each transaction

- **Date / status:** 2026-12-31, accepted by the project owner
- **Decision:** `maxContracts` is 200 if the application gives no other number. Each other call is raw, with the reason `too_many_contracts`.
- **Context:** A permission with 200 contracts made 202 requests, one after the other (B8, CORE-18).
- **Other options:** A lower limit, or no limit.
- **Why:** A normal transaction calls only a few contracts. A limit stops a transaction that was made to cause many requests.
- **Cost:** A very large transaction has calls with no explanation. The reason says so.
- **Reconsider when:** A real transaction reaches the limit.

### D29 The CLI holds a copy of the full English texts

- **Date / status:** 2026-12-31, accepted by the project owner
- **Decision:** `readback-cli/src/default-pack.ts` is a copy of `phrases/en.json` of `readback-labels`. Core keeps only the four intents that have a built-in rule.
- **Context:** The CLI knew 5 sentences without `--locale`, and the labels repo has 24 intents (O4, CORE-23, CLI-16).
- **Other options:** Publish `readback-labels` as an npm package, or continue with the small pack.
- **Why:** The CLI works immediately after the installation, with no more packages.
- **Cost:** After a change in `phrases/en.json`, a person must update the copy. CI of the CLI compares the two and fails if they are different.
- **Reconsider when:** `readback-labels` becomes an npm package for a different reason.

### D30 A repeated build is evidence for `auth`

- **Date / status:** 2026-12-31, accepted by the project owner
- **Decision:** A new evidence kind, `reproduced_build`, permits `auth` in a label file. The review file must have the commit, the versions, the commands and the hash of the result. The first use is `plant` of the KALE farm.
- **Context:** The public source of the KALE farm gives the exact Wasm hash on mainnet, but no evidence kind could say that (LABELS-6).
- **Other options:** Keep `not_proven`, and show these permissions as raw data.
- **Why:** The same hash is stronger evidence than a list by the project. The facts are keys, not text, so `npm run check` can compare the hash and the commit.
- **Cost:** The check cannot do the build. A false statement is possible until a person repeats it, so the file stays a draft.
- **Reconsider when:** CI can repeat the builds.

### D31 An application shows an operation type that it does not know as raw contents

- **Date / status:** 2026-12-31, draft
- **Decision:** The CLI and the web page have a default case for a classic operation that core explains and they do not know. They show the raw contents and say that they do not explain it.
- **Context:** Before, a new operation type in core stopped the type check of both applications, so a pull request for one type could not pass CI.
- **Why:** Contributors can add one type in core first, and the text in the applications later. The reader never sees an empty result.
- **Cost:** The compiler no longer shows each place that needs text for a new type.
- **Reconsider when:** The four repos have one release process.
